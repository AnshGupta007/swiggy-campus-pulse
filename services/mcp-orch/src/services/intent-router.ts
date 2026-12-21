import { randomUUID } from "node:crypto";
import {
  PRICING_RULES,
  type SquadSplitItem,
  type SquadSplitMember,
  type WaveOrder,
} from "@campus-pulse/contracts";
import type { WaveBridgeSource, WaveEngineClient } from "../clients/wave-engine.js";
import { OrchError } from "../errors.js";
import { DEFAULT_SQUAD_FIXTURES } from "../fixtures/mcp-fixtures.js";
import type { SwiggyMcpAdapter } from "../mcp/adapter.js";
import type {
  DineoutRestaurant,
  DineoutSlot,
  EventCartResult,
  FoodCart,
  InstamartCart,
  SceneEventDetails,
  SceneShow,
} from "../mcp/types.js";
import { fromPaise, percentOfPaise, roundInr, splitPaiseEvenly, toPaise } from "../money.js";
import type { CartSyncLockManager } from "./cart-lock.js";

export type CopilotIntent = "CAMPUS_WAVE_COMBO" | "WEEKEND_OUTING";

export interface ParsedWaveItem {
  quantity: number;
  rawTerm: string;
}

export interface ParsedPrompt {
  intent: CopilotIntent;
  windowTime: string;
  siteQuery: string;
  budgetPerHeadInr: number | null;
  day: string;
  redeemDineCash: boolean;
  guestCount: number;
  foodTerms: ParsedWaveItem[];
  instamartTerms: ParsedWaveItem[];
  weekendCategories: string[];
}

export interface UnifiedCheckoutBreakdown {
  waveDeliveryFeeInr: 0;
  wavePackagingFeeInr: 0;
  flatCampusFeePerOrderInr: number;
  ordersCount: number;
  flatCampusFeeTotalInr: number;
  foodSubtotalInr: number;
  foodCouponCode: string | null;
  foodCouponDiscountInr: number;
  discountedFoodSubtotalInr: number;
  foodGstInr: number;
  instamartSubtotalInr: number;
  instamartMinCartThresholdInr: number;
  instamartMinCartSatisfied: boolean;
  instamartUnserviceableCount: number;
  deliveryGstRate: number;
  deliveryGstInr: number;
  gigWelfareCessRate: number;
  gigWelfareCessInr: number;
  messSkipCreditAppliedInr: number;
  appliedMessSkipCreditIds: string[];
  grossTotalInr: number;
  totalPayableInr: number;
  perStudentInr: number;
  budgetPerHeadTargetInr: number | null;
  budgetDeltaInr: number | null;
  dineCashEarnedInr: number;
}

export interface CampusWaveCopilotResponse {
  intent: "CAMPUS_WAVE_COMBO";
  mode: "mock" | "live";
  prompt: string;
  parsed: ParsedPrompt;
  waveSource: WaveBridgeSource;
  site: {
    siteId: string;
    name: string;
    gateRackId: string;
  };
  wave: WaveOrder;
  deliveryAddress: {
    addressId: string;
    label: string;
    lat: number;
    lng: number;
  };
  parallelExecution: {
    executedServers: Array<"food" | "im">;
    completedInParallel: true;
    wallTimeMs: number;
  };
  foodCart: FoodCart;
  instamartCart: InstamartCart;
  cartLock: {
    cartId: string;
    lockId: string;
    expiresAt: string;
  };
  checkoutBreakdown: UnifiedCheckoutBreakdown;
  suggestedSplit: {
    waveId: string;
    totalAmountInr: number;
    dineCashEarned: number;
    members: SquadSplitMember[];
    itemWiseMembers: SquadSplitMember[];
  };
  paymentSafety: {
    allowedMethods: ["UPI_INTENT", "UPI_QR"];
    rawVpaAllowed: false;
    requiresSquadPreSettlement: true;
  };
}

export interface WeekendOutingCopilotResponse {
  intent: "WEEKEND_OUTING";
  mode: "mock" | "live";
  prompt: string;
  parsed: ParsedPrompt;
  parallelExecution: {
    executedServers: Array<"scenes" | "dineout">;
    completedInParallel: true;
    wallTimeMs: number;
  };
  scenes: {
    event: SceneEventDetails;
    selectedShow: SceneShow;
    eventCart: EventCartResult;
    showTimeUnixVerbatim: true;
  };
  dineout: {
    restaurant: DineoutRestaurant;
    selectedSlot: DineoutSlot;
    estimatedSubtotalInr: number;
    estimatedPerHeadInr: number;
    bookingConfirmed: boolean;
  };
  budgetSummary: {
    guestCount: number;
    budgetPerHeadTargetInr: number | null;
    scenesTotalInr: number;
    dineoutTotalInr: number;
    grossTotalInr: number;
    dineCashAvailableInr: number;
    dineCashRedeemedInr: number;
    netTotalInr: number;
    netPerHeadInr: number;
    withinBudget: boolean;
  };
  dineCashLedger: Array<{
    userId: string;
    name: string;
    availableInr: number;
    redeemedInr: number;
  }>;
}

const KNOWN_FOOD_PATTERNS = [
  "eatright paneer rolls",
  "eatright paneer roll",
  "paneer tikka millet bowl",
  "paneer rolls",
  "paneer roll",
  "hyderabadi dum biryani",
  "chicken biryani",
  "biryanis",
  "biryani",
  "millet bowl",
  "dal tadka",
  "phulka combo",
];

const KNOWN_IM_PATTERNS = [
  "cold coffees",
  "cold coffee",
  "iced coffee",
  "maggi",
  "instant noodles",
  "electrolyte",
  "ors",
  "chips",
  "gelato",
];

export function parseWindowTime(prompt: string): string {
  const m12 = prompt.match(/\b(1[0-2]|0?[1-9]):([0-5]\d)\s*(am|pm)\b/i);
  if (m12 && m12[1] && m12[2] && m12[3]) {
    let hour = Number.parseInt(m12[1], 10);
    const minute = m12[2];
    const period = m12[3].toLowerCase();
    if (period === "pm" && hour < 12) hour += 12;
    if (period === "am" && hour === 12) hour = 0;
    return `${String(hour).padStart(2, "0")}:${minute}`;
  }
  const m24 = prompt.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m24 && m24[1] && m24[2]) {
    return `${String(Number.parseInt(m24[1], 10)).padStart(2, "0")}:${m24[2]}`;
  }
  return "23:30";
}

function parseBudgetPerHead(prompt: string): number | null {
  const match = prompt.match(/(?:rs\.?|₹|inr)\s*(\d+(?:\.\d+)?)\s*(?:\/|\s*per\s*)(?:head|student|person)/i);
  if (match && match[1]) {
    return Number.parseFloat(match[1]);
  }
  const under = prompt.match(/under\s*(?:rs\.?|₹|inr)?\s*(\d+(?:\.\d+)?)/i);
  if (under && under[1]) {
    return Number.parseFloat(under[1]);
  }
  return null;
}

function parseSiteQuery(prompt: string): string {
  if (/block\s*b/i.test(prompt)) return "Block B Main Gate";
  if (/block\s*a/i.test(prompt)) return "Block A North Hostel";
  if (/pg\s*hub|north\s*campus\s*pg|south\s*gate\s*pg/i.test(prompt)) return "North Campus PG Hub";
  return "Block B Main Gate";
}

function extractTermQuantities(prompt: string, patterns: string[]): ParsedWaveItem[] {
  const found: ParsedWaveItem[] = [];
  const usedSpans: Array<[number, number]> = [];
  const lower = prompt.toLowerCase();

  for (const term of patterns) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(\\d+)\\s+${escaped}\\b`, "gi");
    let m: RegExpExecArray | null;
    while ((m = regex.exec(lower)) !== null) {
      const start = m.index;
      const end = m.index + m[0].length;
      const overlaps = usedSpans.some(([s, e]) => start < e && end > s);
      if (overlaps) continue;
      usedSpans.push([start, end]);
      const qty = Number.parseInt(m[1] ?? "1", 10);
      if (qty > 0) {
        found.push({ quantity: qty, rawTerm: term });
      }
    }
  }
  return found;
}

export function parseSquadPrompt(prompt: string, defaultGuestCount = 4): ParsedPrompt {
  const lower = prompt.toLowerCase();
  const isWeekend =
    /\b(weekend|saturday|sunday|comedy|standup|concert|music|show|event|dineout|dinecash|dinner|table|redeem)\b/i.test(
      lower
    ) && !/\b(wave|paneer|biryani|cold coffee|maggi)\b/i.test(lower);

  const foodTerms = extractTermQuantities(lower, KNOWN_FOOD_PATTERNS);
  const instamartTerms = extractTermQuantities(lower, KNOWN_IM_PATTERNS);

  const day = /\bsunday\b/i.test(lower) ? "SUNDAY" : "SATURDAY";
  const weekendCategories: string[] = [];
  if (/\b(comedy|standup|laugh)\b/i.test(lower)) weekendCategories.push("COMEDY");
  if (/\b(music|concert|open mic)\b/i.test(lower)) weekendCategories.push("MUSIC");
  if (/\b(dinner|dineout|table|food)\b/i.test(lower)) weekendCategories.push("DINNER");

  const inferredCount = Math.max(
    foodTerms.reduce((acc, item) => acc + item.quantity, 0),
    instamartTerms.reduce((acc, item) => acc + item.quantity, 0),
    0
  );

  const explicitSquad = prompt.match(/\b(\d+)\s*(?:students?|people|friends?|guests?|heads?)\b/i);
  const guestCount = explicitSquad?.[1]
    ? Number.parseInt(explicitSquad[1], 10)
    : inferredCount > 0 && !isWeekend
      ? inferredCount
      : defaultGuestCount;

  return {
    intent: isWeekend ? "WEEKEND_OUTING" : "CAMPUS_WAVE_COMBO",
    windowTime: parseWindowTime(prompt),
    siteQuery: parseSiteQuery(prompt),
    budgetPerHeadInr: parseBudgetPerHead(prompt),
    day,
    redeemDineCash: /\b(dinecash|redeem)\b/i.test(lower),
    guestCount: Math.max(1, guestCount),
    foodTerms,
    instamartTerms,
    weekendCategories,
  };
}

export interface CopilotPromptOptions {
  prompt: string;
  squadMembers?: Array<{ userId: string; name: string; dineCashBalanceInr?: number }>;
  applyMessSkipCredits?: boolean;
  guestCount?: number;
  cartId?: string;
}

export class AgenticIntentRouter {
  private readonly mcp: SwiggyMcpAdapter;
  private readonly waveEngine: WaveEngineClient;
  private readonly cartLocks: CartSyncLockManager;
  private readonly dineCashBalances = new Map<string, { userId: string; name: string; balanceInr: number; ordersCompleted: number }>();

  constructor(
    mcp: SwiggyMcpAdapter,
    waveEngine: WaveEngineClient,
    cartLocks: CartSyncLockManager
  ) {
    this.mcp = mcp;
    this.waveEngine = waveEngine;
    this.cartLocks = cartLocks;
    for (const member of DEFAULT_SQUAD_FIXTURES) {
      this.dineCashBalances.set(member.userId, {
        userId: member.userId,
        name: member.name,
        balanceInr: member.dineCashBalanceInr,
        ordersCompleted: member.ordersCompleted,
      });
    }
  }

  getDineCashLedger(): Array<{ userId: string; name: string; balanceInr: number; ordersCompleted: number }> {
    return Array.from(this.dineCashBalances.values()).map((r) => ({ ...r }));
  }

  creditDineCash(members: Array<{ userId: string; name: string }>, amountPerMemberInr: number): void {
    for (const m of members) {
      const existing = this.dineCashBalances.get(m.userId);
      if (existing) {
        existing.balanceInr = roundInr(existing.balanceInr + amountPerMemberInr);
        existing.ordersCompleted += 1;
      } else {
        this.dineCashBalances.set(m.userId, {
          userId: m.userId,
          name: m.name,
          balanceInr: roundInr(amountPerMemberInr),
          ordersCompleted: 1,
        });
      }
    }
  }

  async handlePrompt(
    options: CopilotPromptOptions
  ): Promise<CampusWaveCopilotResponse | WeekendOutingCopilotResponse> {
    const squad =
      options.squadMembers && options.squadMembers.length > 0
        ? options.squadMembers
        : DEFAULT_SQUAD_FIXTURES.slice(0, options.guestCount ?? 4).map((m) => ({
            userId: m.userId,
            name: m.name,
            dineCashBalanceInr: m.dineCashBalanceInr,
          }));

    const parsed = parseSquadPrompt(options.prompt, squad.length);
    if (options.guestCount && options.guestCount > 0) {
      parsed.guestCount = options.guestCount;
    }

    if (parsed.intent === "WEEKEND_OUTING") {
      return this.executeWeekendOuting(options.prompt, parsed, squad);
    }

    return this.executeCampusWaveCombo(options, parsed, squad);
  }

  private async executeCampusWaveCombo(
    options: CopilotPromptOptions,
    parsed: ParsedPrompt,
    squad: Array<{ userId: string; name: string }>
  ): Promise<CampusWaveCopilotResponse> {
    const startedAt = Date.now();
    const cartSuffix = randomUUID().slice(0, 8).toUpperCase();
    const foodCartId = options.cartId ? `FOOD-${options.cartId}` : `FOOD-CART-${cartSuffix}`;
    const imCartId = options.cartId ?? `IM-CART-${cartSuffix}`;
    const draftOwnerId = `DRAFT-${cartSuffix}`;

    const [waveRes, addresses] = await Promise.all([
      this.waveEngine.resolveWaveForSiteAndWindow(parsed.siteQuery, parsed.windowTime),
      this.mcp.food.get_addresses(),
    ]);

    const deliveryAddress =
      addresses.find((a) => a.siteId === waveRes.site.siteId) ??
      addresses.find((a) => a.isDefault) ??
      addresses[0] ??
      (await this.mcp.food.create_address({
        label: waveRes.site.name,
        addressLine: `Thermal Drop-Rack ${waveRes.site.gateRackId}, ${waveRes.site.name}`,
        siteId: waveRes.site.siteId,
        lat: 12.9716,
        lng: 77.5946,
      }));

    // Acquire cart sync lock so mobile app cannot overwrite active MCP IM cart.
    // Release automatically on any error path so failed drafts never leak locks.
    const lock = this.cartLocks.acquire(imCartId, draftOwnerId);

    let foodCart: Awaited<ReturnType<AgenticIntentRouter["buildFoodCart"]>>;
    let instamartCart: Awaited<ReturnType<AgenticIntentRouter["buildInstamartCart"]>>;
    let messCredits: Awaited<ReturnType<WaveEngineClient["getAvailableMessCredits"]>>;
    let wallTimeMs = 0;

    try {
      // Execute Food + Instamart MCP orchestration in parallel.
      [foodCart, instamartCart, messCredits] = await Promise.all([
        this.buildFoodCart(foodCartId, deliveryAddress.addressId, deliveryAddress.lat, deliveryAddress.lng, parsed.foodTerms),
        this.buildInstamartCart(imCartId, deliveryAddress.addressId, parsed.instamartTerms),
        options.applyMessSkipCredits === false
          ? Promise.resolve([])
          : this.waveEngine.getAvailableMessCredits(squad.map((m) => m.userId)),
      ]);

      wallTimeMs = Date.now() - startedAt;

      if (!instamartCart.minCartSatisfied) {
        throw new OrchError(
          400,
          "INSTAMART_MIN_CART_NOT_MET",
          `Instamart cart Rs ${instamartCart.subtotalInr} is below minimum Rs ${instamartCart.minCartThresholdInr}. Add Rs ${instamartCart.shortfallInr} more.`,
          { instamartCart }
        );
      }

      if (instamartCart.unserviceableItems.length > 0) {
        throw new OrchError(
          400,
          "INSTAMART_UNSERVICEABLE_ITEMS",
          "Instamart cart contains unserviceable items at the selected campus pod.",
          { unserviceableItems: instamartCart.unserviceableItems }
        );
      }
    } catch (err) {
      try {
        this.cartLocks.release(imCartId, lock.lockId);
      } catch {
        // Ignore if already expired/released.
      }
      throw err;
    }

    const ordersCount = Math.max(1, squad.length);
    const flatCampusFeeTotalPaise = toPaise(PRICING_RULES.flatCampusFeeInr) * ordersCount;
    const deliveryGstPaise = percentOfPaise(flatCampusFeeTotalPaise, PRICING_RULES.deliveryGstRate);
    const gigWelfareCessPaise = percentOfPaise(flatCampusFeeTotalPaise, PRICING_RULES.gigWelfareCessRate);

    const discountedFoodPaise = toPaise(foodCart.discountedSubtotalInr);
    const foodGstPaise = toPaise(foodCart.foodGstInr);
    const imSubtotalPaise = toPaise(instamartCart.subtotalInr);

    const grossTotalPaise =
      discountedFoodPaise +
      foodGstPaise +
      imSubtotalPaise +
      flatCampusFeeTotalPaise +
      deliveryGstPaise +
      gigWelfareCessPaise;

    const appliedCreditIds: string[] = [];
    let messCreditPaise = 0;
    for (const credit of messCredits) {
      if (messCreditPaise + toPaise(credit.studentCreditInr) <= grossTotalPaise) {
        messCreditPaise += toPaise(credit.studentCreditInr);
        appliedCreditIds.push(credit.creditId);
      }
    }

    const totalPayablePaise = Math.max(0, grossTotalPaise - messCreditPaise);
    const evenPaise = splitPaiseEvenly(totalPayablePaise, ordersCount);
    const perStudentInr = fromPaise(Math.round(totalPayablePaise / ordersCount));
    const dineCashEarnedInr = roundInr(PRICING_RULES.dineCashEarnedPerOrderInr * ordersCount);

    // Assign food & IM items round-robin across squad members for item-wise UPI transparency.
    const foodPool: SquadSplitItem[] = [];
    for (const line of foodCart.items) {
      for (let i = 0; i < line.quantity; i += 1) {
        foodPool.push({
          skuId: line.itemId,
          name: line.name,
          quantity: 1,
          unitPriceInr: line.unitPriceInr,
        });
      }
    }
    const imPool: SquadSplitItem[] = [];
    for (const line of instamartCart.items) {
      for (let i = 0; i < line.quantity; i += 1) {
        imPool.push({
          skuId: line.skuId,
          name: line.name,
          quantity: 1,
          unitPriceInr: line.unitPriceInr,
        });
      }
    }

    // Distribute ALL food & IM items round-robin across squad members so shares match assigned items.
    const assignedFoodByIdx: SquadSplitItem[][] = squad.map(() => []);
    foodPool.forEach((item, poolIdx) => {
      assignedFoodByIdx[poolIdx % ordersCount]?.push(item);
    });
    const assignedImByIdx: SquadSplitItem[][] = squad.map(() => []);
    imPool.forEach((item, poolIdx) => {
      assignedImByIdx[poolIdx % ordersCount]?.push(item);
    });

    const members: SquadSplitMember[] = squad.map((m, idx) => ({
      userId: m.userId,
      name: m.name,
      items: [...(assignedFoodByIdx[idx] ?? []), ...(assignedImByIdx[idx] ?? [])],
      shareInr: fromPaise(evenPaise[idx] ?? 0),
      upiStatus: "PENDING",
    }));

    // Item-wise proportional share breakdown (reconciles to exact totalPayablePaise).
    const rawItemTotals = squad.map((_m, idx) => {
      const f = (assignedFoodByIdx[idx] ?? []).reduce((sum, it) => sum + toPaise(it.unitPriceInr), 0);
      const discountedF =
        foodCart.subtotalInr > 0
          ? Math.round(f * (discountedFoodPaise / toPaise(foodCart.subtotalInr)))
          : 0;
      const fGst = percentOfPaise(discountedF, PRICING_RULES.deliveryGstRate);
      const im = (assignedImByIdx[idx] ?? []).reduce((sum, it) => sum + toPaise(it.unitPriceInr), 0);
      const fees =
        toPaise(PRICING_RULES.flatCampusFeeInr) +
        percentOfPaise(toPaise(PRICING_RULES.flatCampusFeeInr), PRICING_RULES.deliveryGstRate) +
        percentOfPaise(toPaise(PRICING_RULES.flatCampusFeeInr), PRICING_RULES.gigWelfareCessRate);
      return discountedF + fGst + im + fees;
    });
    const creditPerMember = splitPaiseEvenly(messCreditPaise, ordersCount);
    const itemWisePaise = rawItemTotals.map((amt, idx) => Math.max(0, amt - (creditPerMember[idx] ?? 0)));
    const itemDrift = totalPayablePaise - itemWisePaise.reduce((a, b) => a + b, 0);
    if (itemWisePaise.length > 0 && itemDrift !== 0) {
      itemWisePaise[0] = (itemWisePaise[0] ?? 0) + itemDrift;
    }

    const itemWiseMembers: SquadSplitMember[] = members.map((m, idx) => ({
      ...m,
      shareInr: fromPaise(itemWisePaise[idx] ?? 0),
    }));

    const checkoutBreakdown: UnifiedCheckoutBreakdown = {
      waveDeliveryFeeInr: 0,
      wavePackagingFeeInr: 0,
      flatCampusFeePerOrderInr: PRICING_RULES.flatCampusFeeInr,
      ordersCount,
      flatCampusFeeTotalInr: fromPaise(flatCampusFeeTotalPaise),
      foodSubtotalInr: foodCart.subtotalInr,
      foodCouponCode: foodCart.appliedCoupon,
      foodCouponDiscountInr: foodCart.couponDiscountInr,
      discountedFoodSubtotalInr: foodCart.discountedSubtotalInr,
      foodGstInr: foodCart.foodGstInr,
      instamartSubtotalInr: instamartCart.subtotalInr,
      instamartMinCartThresholdInr: instamartCart.minCartThresholdInr,
      instamartMinCartSatisfied: instamartCart.minCartSatisfied,
      instamartUnserviceableCount: instamartCart.unserviceableItems.length,
      deliveryGstRate: PRICING_RULES.deliveryGstRate,
      deliveryGstInr: fromPaise(deliveryGstPaise),
      gigWelfareCessRate: PRICING_RULES.gigWelfareCessRate,
      gigWelfareCessInr: fromPaise(gigWelfareCessPaise),
      messSkipCreditAppliedInr: fromPaise(messCreditPaise),
      appliedMessSkipCreditIds: appliedCreditIds,
      grossTotalInr: fromPaise(grossTotalPaise),
      totalPayableInr: fromPaise(totalPayablePaise),
      perStudentInr,
      budgetPerHeadTargetInr: parsed.budgetPerHeadInr,
      budgetDeltaInr:
        parsed.budgetPerHeadInr !== null ? roundInr(perStudentInr - parsed.budgetPerHeadInr) : null,
      dineCashEarnedInr,
    };

    return {
      intent: "CAMPUS_WAVE_COMBO",
      mode: this.mcp.mode,
      prompt: options.prompt,
      parsed,
      waveSource: waveRes.source,
      site: {
        siteId: waveRes.site.siteId,
        name: waveRes.site.name,
        gateRackId: waveRes.site.gateRackId,
      },
      wave: waveRes.wave,
      deliveryAddress: {
        addressId: deliveryAddress.addressId,
        label: deliveryAddress.label,
        lat: deliveryAddress.lat,
        lng: deliveryAddress.lng,
      },
      parallelExecution: {
        executedServers: ["food", "im"],
        completedInParallel: true,
        wallTimeMs,
      },
      foodCart,
      instamartCart,
      cartLock: {
        cartId: imCartId,
        lockId: lock.lockId,
        expiresAt: lock.expiresAt,
      },
      checkoutBreakdown,
      suggestedSplit: {
        waveId: waveRes.wave.waveId,
        totalAmountInr: checkoutBreakdown.totalPayableInr,
        dineCashEarned: dineCashEarnedInr,
        members,
        itemWiseMembers,
      },
      paymentSafety: {
        allowedMethods: ["UPI_INTENT", "UPI_QR"],
        rawVpaAllowed: false,
        requiresSquadPreSettlement: true,
      },
    };
  }

  private async buildFoodCart(
    cartId: string,
    addressId: string,
    lat: number,
    lng: number,
    terms: ParsedWaveItem[]
  ): Promise<FoodCart> {
    if (terms.length === 0) {
      return this.mcp.food.get_food_cart({ cartId });
    }

    const restaurants = await this.mcp.food.search_restaurants({ lat, lng });
    if (restaurants.length === 0) {
      throw new OrchError(404, "NO_OPEN_RESTAURANTS", "No OPEN restaurants found near campus gate.");
    }

    const menuHits = await Promise.all(
      terms.map(async (term) => {
        const items = await this.mcp.food.search_menu({ query: term.rawTerm });
        const openMatch = items.find((i) => restaurants.some((r) => r.restaurantId === i.restaurantId) && i.inStock);
        if (!openMatch) {
          throw new OrchError(404, "MENU_ITEM_NOT_FOUND", `Could not find OPEN menu item for '${term.rawTerm}'.`);
        }
        return {
          itemId: openMatch.itemId,
          restaurantId: openMatch.restaurantId,
          quantity: term.quantity,
        };
      })
    );

    await this.mcp.food.update_food_cart({ cartId, addressId, items: menuHits });
    const coupons = await this.mcp.food.fetch_food_coupons({ cartId });
    const bestCoupon = coupons.find((c) => c.waveOnly) ?? coupons[0];
    if (bestCoupon) {
      await this.mcp.food.apply_food_coupon({ cartId, couponCode: bestCoupon.code });
    }
    return this.mcp.food.get_food_cart({ cartId });
  }

  private async buildInstamartCart(
    cartId: string,
    addressId: string,
    terms: ParsedWaveItem[]
  ): Promise<InstamartCart> {
    if (terms.length === 0) {
      return this.mcp.im.get_cart({ cartId });
    }

    await this.mcp.im.your_go_to_items();
    const skuLines = await Promise.all(
      terms.map(async (term) => {
        const products = await this.mcp.im.search_products({ query: term.rawTerm });
        const matched = products.find((p) => p.serviceable && p.inStock) ?? products[0];
        if (!matched) {
          throw new OrchError(404, "INSTAMART_SKU_NOT_FOUND", `No Instamart SKU matched '${term.rawTerm}'.`);
        }
        return {
          spinId: matched.spinId,
          skuId: matched.skuId,
          quantity: term.quantity,
        };
      })
    );

    await this.mcp.im.update_cart({ cartId, addressId, items: skuLines });
    return this.mcp.im.get_cart({ cartId });
  }

  private async executeWeekendOuting(
    prompt: string,
    parsed: ParsedPrompt,
    squad: Array<{ userId: string; name: string }>
  ): Promise<WeekendOutingCopilotResponse> {
    const startedAt = Date.now();
    const guestCount = Math.max(1, parsed.guestCount || squad.length);
    const locations = await this.mcp.scenes.get_saved_locations();
    const loc = locations[0] ?? {
      locationId: "LOC-CAMPUS-BLR",
      city: "Bengaluru",
      area: "Campus North",
      latitude: 12.9716,
      longitude: 77.5946,
    };

    const sceneQuery = parsed.weekendCategories.includes("COMEDY")
      ? "comedy"
      : parsed.weekendCategories.includes("MUSIC")
        ? "music"
        : "";

    // Execute Scenes + Dineout MCP calls in parallel.
    const [scenesBundle, dineoutBundle] = await Promise.all([
      (async () => {
        const events = await this.mcp.scenes.discover_events({
          query: sceneQuery,
          day: parsed.day,
          lat: loc.latitude,
          lng: loc.longitude,
        });
        const chosen = events[0];
        if (!chosen) {
          throw new OrchError(404, "SCENE_EVENT_NOT_FOUND", `No ${parsed.day} events matched '${sceneQuery}'.`);
        }
        const [eventDetails, shows] = await Promise.all([
          this.mcp.scenes.get_event_details({ eventId: chosen.eventId }),
          this.mcp.scenes.list_event_shows({ eventId: chosen.eventId, day: parsed.day }),
        ]);
        const selectedShow = shows[0];
        if (!selectedShow) {
          throw new OrchError(404, "SCENE_SHOW_NOT_FOUND", `No shows available for event '${chosen.eventId}'.`);
        }
        // Pass show_time_unix strictly verbatim (zero ISO conversion / rounding).
        const eventCart = await this.mcp.scenes.create_event_cart({
          venueId: selectedShow.venueId,
          showId: selectedShow.showId,
          ticketId: selectedShow.ticketId,
          showTime: selectedShow.show_time_unix,
          guestCount,
          latitude: eventDetails.latitude,
          longitude: eventDetails.longitude,
        });
        return { event: eventDetails, selectedShow, eventCart };
      })(),
      (async () => {
        const restaurants = await this.mcp.dineout.search_restaurants_dineout({
          query: "dinner",
          lat: loc.latitude,
          lng: loc.longitude,
        });
        const chosen =
          restaurants.find((r) => r.dineCashEligible) ??
          restaurants[0];
        if (!chosen) {
          throw new OrchError(404, "DINEOUT_NOT_FOUND", "No Dineout dinner restaurants found nearby.");
        }
        const [details, slots] = await Promise.all([
          this.mcp.dineout.get_restaurant_details({ restaurantId: chosen.restaurantId }),
          this.mcp.dineout.get_available_slots({ restaurantId: chosen.restaurantId, day: parsed.day }),
        ]);
        const selectedSlot = slots[0] ?? details.slots[0];
        if (!selectedSlot) {
          throw new OrchError(404, "DINEOUT_SLOT_NOT_FOUND", `No ${parsed.day} dinner slots open at '${chosen.name}'.`);
        }
        return { restaurant: chosen, selectedSlot };
      })(),
    ]);

    const scenesTotalPaise = toPaise(scenesBundle.eventCart.totalAmountInr);
    const dineoutTotalPaise = toPaise(dineoutBundle.restaurant.costForOneInr) * guestCount;
    const grossTotalPaise = scenesTotalPaise + dineoutTotalPaise;

    // Tally, apply, and deduct DineCash redemption atomically from ledger.
    const dineCashLedger = squad.slice(0, guestCount).map((m) => {
      let record = this.dineCashBalances.get(m.userId);
      if (!record && typeof (m as { dineCashBalanceInr?: number }).dineCashBalanceInr === "number") {
        record = {
          userId: m.userId,
          name: m.name,
          balanceInr: roundInr(Math.max(0, (m as { dineCashBalanceInr?: number }).dineCashBalanceInr ?? 0)),
          ordersCompleted: 0,
        };
        this.dineCashBalances.set(m.userId, record);
      }
      const availableInr = record?.balanceInr ?? 0;
      return {
        userId: m.userId,
        name: m.name,
        availableInr,
        redeemedInr: 0,
      };
    });

    const totalAvailablePaise = dineCashLedger.reduce((sum, r) => sum + toPaise(r.availableInr), 0);
    let redeemedPaise = 0;
    if (parsed.redeemDineCash && totalAvailablePaise > 0) {
      const maxRedeemPaise = Math.min(totalAvailablePaise, grossTotalPaise);
      let remainingToRedeem = maxRedeemPaise;
      for (const row of dineCashLedger) {
        if (remainingToRedeem <= 0) break;
        const avail = toPaise(row.availableInr);
        const take = Math.min(avail, remainingToRedeem);
        row.redeemedInr = fromPaise(take);
        remainingToRedeem -= take;
        redeemedPaise += take;
        const record = this.dineCashBalances.get(row.userId);
        if (record && take > 0) {
          record.balanceInr = fromPaise(Math.max(0, toPaise(record.balanceInr) - take));
        }
      }
    }

    const netTotalPaise = Math.max(0, grossTotalPaise - redeemedPaise);
    const netPerHeadInr = fromPaise(Math.round(netTotalPaise / guestCount));
    const withinBudget =
      parsed.budgetPerHeadInr === null || netPerHeadInr <= parsed.budgetPerHeadInr;

    return {
      intent: "WEEKEND_OUTING",
      mode: this.mcp.mode,
      prompt,
      parsed,
      parallelExecution: {
        executedServers: ["scenes", "dineout"],
        completedInParallel: true,
        wallTimeMs: Date.now() - startedAt,
      },
      scenes: {
        ...scenesBundle,
        showTimeUnixVerbatim: true,
      },
      dineout: {
        restaurant: dineoutBundle.restaurant,
        selectedSlot: dineoutBundle.selectedSlot,
        estimatedSubtotalInr: fromPaise(dineoutTotalPaise),
        estimatedPerHeadInr: dineoutBundle.restaurant.costForOneInr,
        bookingConfirmed: false,
      },
      budgetSummary: {
        guestCount,
        budgetPerHeadTargetInr: parsed.budgetPerHeadInr,
        scenesTotalInr: fromPaise(scenesTotalPaise),
        dineoutTotalInr: fromPaise(dineoutTotalPaise),
        grossTotalInr: fromPaise(grossTotalPaise),
        dineCashAvailableInr: fromPaise(totalAvailablePaise),
        dineCashRedeemedInr: fromPaise(redeemedPaise),
        netTotalInr: fromPaise(netTotalPaise),
        netPerHeadInr,
        withinBudget,
      },
      dineCashLedger,
    };
  }
}
