"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  PRICING_RULES,
  fromPaise,
  toPaise,
  type CampusSite,
  type CartFoodEntry,
  type CartInstamartEntry,
  type CatalogFoodItem,
  type CopilotMessage,
  type DineCashOffer,
  type InstamartNightDropItem,
  type MealSlot,
  type MessSkipCredit,
  type RackCubby,
  type RedeemedVoucher,
  type SquadSplitSession,
  type SwiggyMcpMode,
  type WaveOrder,
} from "./contracts";
import {
  CAMPUS_SITES,
  DEMO_STUDENT,
  DINECASH_OFFERS,
  INITIAL_COPILOT_MESSAGES,
  INITIAL_MESS_SKIP_CREDITS,
  INITIAL_SQUAD_SPLIT,
  INITIAL_WAVE_ORDERS,
  WAVE_DISPLAY_META,
  buildRackCubbies,
} from "./fixtures";
import { calculateWaveCartPricing, type WaveCartPricingResult } from "./pricing";

const STORAGE_KEY = "campus-pulse-student-web-v1";

interface PersistedState {
  selectedSiteId: string;
  waveOrders: WaveOrder[];
  foodCart: CartFoodEntry[];
  instamartCart: CartInstamartEntry[];
  messSkipCredits: MessSkipCredit[];
  applyMessCredit: boolean;
  squadSplit: SquadSplitSession;
  copilotMessages: CopilotMessage[];
  rackCubbies: Record<string, RackCubby[]>;
  rewardedWaveIds: string[];
  joinedWaveIds: string[];
  dineCashBalanceInr: number;
  ordersCompleted: number;
  waveStreak: number;
  redeemedVouchers: RedeemedVoucher[];
}

function buildInitialCountdowns(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const [waveId, meta] of Object.entries(WAVE_DISPLAY_META)) {
    map[waveId] = meta.initialSecondsLeft;
  }
  for (const wave of INITIAL_WAVE_ORDERS) {
    if (map[wave.waveId] === undefined) {
      map[wave.waveId] = wave.status === "OPEN" ? 8 * 60 : 0;
    }
  }
  return map;
}

function buildInitialPersistedState(): PersistedState {
  return {
    selectedSiteId: DEMO_STUDENT.hostelId,
    waveOrders: INITIAL_WAVE_ORDERS,
    foodCart: [],
    instamartCart: [],
    messSkipCredits: INITIAL_MESS_SKIP_CREDITS,
    applyMessCredit: false,
    squadSplit: INITIAL_SQUAD_SPLIT,
    copilotMessages: INITIAL_COPILOT_MESSAGES,
    rackCubbies: {
      "RACK-B1": buildRackCubbies("RACK-B1", "WAVE-HOSTEL-B-2330"),
    },
    rewardedWaveIds: [],
    joinedWaveIds: [],
    dineCashBalanceInr: DEMO_STUDENT.dineCashBalanceInr,
    ordersCompleted: DEMO_STUDENT.ordersCompleted,
    waveStreak: DEMO_STUDENT.waveStreak,
    redeemedVouchers: [],
  };
}

export interface PulseContextValue {
  hydrated: boolean;
  mode: SwiggyMcpMode | "mock-fallback";
  sites: CampusSite[];
  selectedSite: CampusSite;
  setSelectedSiteId: (siteId: string) => void;
  waveOrders: WaveOrder[];
  activeWaveForSite: WaveOrder;
  getWaveById: (waveId: string) => WaveOrder | undefined;
  waveCountdowns: Record<string, number>;
  foodCart: CartFoodEntry[];
  instamartCart: CartInstamartEntry[];
  cartCount: number;
  cartPricing: WaveCartPricingResult;
  addFoodItem: (item: CatalogFoodItem) => void;
  decFoodItem: (itemId: string) => void;
  addInstamartItem: (sku: InstamartNightDropItem) => void;
  decInstamartItem: (skuId: string) => void;
  clearCart: () => void;
  messSkipCredits: MessSkipCredit[];
  availableMessCreditInr: number;
  applyMessCredit: boolean;
  setApplyMessCredit: (value: boolean) => void;
  skipMealSlot: (mealSlot: MealSlot) => Promise<{ ok: boolean; message: string }>;
  joinWaveFromCart: () => Promise<{ ok: boolean; waveId: string; message: string }>;
  squadSplit: SquadSplitSession;
  toggleMemberUpiStatus: (userId: string) => Promise<{ ok: boolean; message: string }>;
  copilotMessages: CopilotMessage[];
  copilotSending: boolean;
  sendCopilotPrompt: (prompt: string) => Promise<{ ok: boolean; message: string }>;
  getCubbiesForRack: (rackId: string, waveId: string) => RackCubby[];
  unlockCubby: (params: {
    rackId: string;
    waveId: string;
    cubbyId: string;
    otp?: string;
    qrSealToken?: string;
  }) => Promise<{ ok: boolean; message: string; dineCashAwarded: number }>;
  setSealTampered: (rackId: string, waveId: string, cubbyId: string, tampered: boolean) => void;
  dineCashBalanceInr: number;
  ordersCompleted: number;
  waveStreak: number;
  redeemedVouchers: RedeemedVoucher[];
  redeemOffer: (offer: DineCashOffer) => Promise<{ ok: boolean; message: string; voucher?: RedeemedVoucher }>;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  resetDemoState: () => void;
}

const PulseContext = createContext<PulseContextValue | null>(null);

export function PulseProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(buildInitialPersistedState);
  const [hydrated, setHydrated] = useState(false);
  const [mode, setMode] = useState<SwiggyMcpMode | "mock-fallback">("mock");
  const [sites, setSites] = useState<CampusSite[]>(CAMPUS_SITES);
  const [waveCountdowns, setWaveCountdowns] = useState<Record<string, number>>(buildInitialCountdowns);
  const [copilotSending, setCopilotSending] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const hasBootstrapped = useRef(false);

  // Hydrate persisted state cleanly on client after SSR
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        setState((prev) => ({
          ...prev,
          ...parsed,
        }));
      }
    } catch {
      // Ignore corrupt localStorage silently
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist changes to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota full or blocked
    }
  }, [hydrated, state]);

  // Silent bootstrap against BFF (/api/pulse/bootstrap) — always returns 200
  useEffect(() => {
    if (hasBootstrapped.current) return;
    hasBootstrapped.current = true;
    void (async () => {
      try {
        const res = await fetch("/api/pulse/bootstrap", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          source?: SwiggyMcpMode | "mock-fallback";
          sites?: CampusSite[];
        };
        if (data.source) setMode(data.source);
        if (data.source === "live" && Array.isArray(data.sites) && data.sites.length > 0) {
          setSites(data.sites);
        }
      } catch {
        // Offline / static preview safety
      }
    })();
  }, []);

  // Live 1-second wave countdown ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setWaveCountdowns((prev) => {
        const next: Record<string, number> = {};
        let changed = false;
        for (const [k, v] of Object.entries(prev)) {
          if (v > 0) {
            next[k] = v - 1;
            changed = true;
          } else {
            next[k] = 0;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const selectedSite = useMemo(
    () => sites.find((s) => s.siteId === state.selectedSiteId) ?? sites[0] ?? CAMPUS_SITES[0]!,
    [sites, state.selectedSiteId]
  );

  const activeWaveForSite = useMemo(() => {
    const bySite = state.waveOrders.filter((w) => w.siteId === selectedSite.siteId);
    const open = bySite.find((w) => w.status === "OPEN");
    return open ?? bySite[0] ?? state.waveOrders[0]!;
  }, [state.waveOrders, selectedSite.siteId]);

  const availableMessCreditInr = useMemo(() => {
    const creditedPaise = state.messSkipCredits
      .filter((c) => c.status === "CREDITED")
      .reduce((acc, c) => acc + toPaise(c.studentCreditInr), 0);
    return fromPaise(creditedPaise);
  }, [state.messSkipCredits]);

  const foodSubtotalInr = useMemo(
    () => fromPaise(state.foodCart.reduce((acc, entry) => acc + toPaise(entry.item.priceInr) * entry.quantity, 0)),
    [state.foodCart]
  );

  const instamartSubtotalInr = useMemo(
    () =>
      fromPaise(
        state.instamartCart.reduce((acc, entry) => acc + toPaise(entry.sku.priceInr) * entry.quantity, 0)
      ),
    [state.instamartCart]
  );

  const cartCount = useMemo(
    () =>
      state.foodCart.reduce((acc, e) => acc + e.quantity, 0) +
      state.instamartCart.reduce((acc, e) => acc + e.quantity, 0),
    [state.foodCart, state.instamartCart]
  );

  const cartPricing = useMemo(() => {
    const appliedCredit = state.applyMessCredit
      ? Math.min(availableMessCreditInr, PRICING_RULES.MESS_SKIP_STUDENT_CREDIT_INR)
      : 0;
    return calculateWaveCartPricing({
      foodSubtotalInr,
      instamartSubtotalInr,
      mode: activeWaveForSite.status === "FALLBACK_ECO" ? "FALLBACK_ECO" : "WAVE",
      messCreditAppliedInr: appliedCredit,
      ordersCount: 1,
    });
  }, [activeWaveForSite.status, availableMessCreditInr, foodSubtotalInr, instamartSubtotalInr, state.applyMessCredit]);

  const setSelectedSiteId = useCallback((siteId: string) => {
    setState((prev) => ({ ...prev, selectedSiteId: siteId }));
  }, []);

  const getWaveById = useCallback(
    (waveId: string) => state.waveOrders.find((w) => w.waveId === waveId),
    [state.waveOrders]
  );

  const addFoodItem = useCallback((item: CatalogFoodItem) => {
    setState((prev) => {
      const existing = prev.foodCart.find((e) => e.item.itemId === item.itemId);
      const nextCart = existing
        ? prev.foodCart.map((e) =>
            e.item.itemId === item.itemId ? { ...e, quantity: e.quantity + 1 } : e
          )
        : [...prev.foodCart, { item, quantity: 1 }];
      return { ...prev, foodCart: nextCart };
    });
  }, []);

  const decFoodItem = useCallback((itemId: string) => {
    setState((prev) => ({
      ...prev,
      foodCart: prev.foodCart
        .map((e) => (e.item.itemId === itemId ? { ...e, quantity: e.quantity - 1 } : e))
        .filter((e) => e.quantity > 0),
    }));
  }, []);

  const addInstamartItem = useCallback((sku: InstamartNightDropItem) => {
    setState((prev) => {
      const existing = prev.instamartCart.find((e) => e.sku.skuId === sku.skuId);
      const nextCart = existing
        ? prev.instamartCart.map((e) =>
            e.sku.skuId === sku.skuId ? { ...e, quantity: e.quantity + 1 } : e
          )
        : [...prev.instamartCart, { sku, quantity: 1 }];
      return { ...prev, instamartCart: nextCart };
    });
  }, []);

  const decInstamartItem = useCallback((skuId: string) => {
    setState((prev) => ({
      ...prev,
      instamartCart: prev.instamartCart
        .map((e) => (e.sku.skuId === skuId ? { ...e, quantity: e.quantity - 1 } : e))
        .filter((e) => e.quantity > 0),
    }));
  }, []);

  const clearCart = useCallback(() => {
    setState((prev) => ({ ...prev, foodCart: [], instamartCart: [] }));
  }, []);

  const setApplyMessCredit = useCallback((value: boolean) => {
    setState((prev) => ({ ...prev, applyMessCredit: value }));
  }, []);

  const skipMealSlot = useCallback(
    async (mealSlot: MealSlot): Promise<{ ok: boolean; message: string }> => {
      if (selectedSite.type === "PG_HUB") {
        return {
          ok: false,
          message: "Mess-Skip credits are only available for residential hostels.",
        };
      }
      const alreadySkipped = state.messSkipCredits.some(
        (c) => c.hostelId === selectedSite.siteId && c.mealSlot === mealSlot
      );
      if (alreadySkipped) {
        return { ok: false, message: `${mealSlot.toLowerCase()} is already skipped.` };
      }

      let payload: { ok?: boolean; message?: string; credit?: MessSkipCredit };
      try {
        const res = await fetch("/api/pulse/mess/skip", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: DEMO_STUDENT.studentId,
            hostelId: selectedSite.siteId,
            mealSlot,
          }),
        });
        payload = (await res.json()) as typeof payload;
        if (!res.ok || !payload.ok || !payload.credit) {
          return { ok: false, message: payload.message ?? "Could not skip this meal slot." };
        }
      } catch {
        return { ok: false, message: "Network error while skipping meal slot." };
      }
      setState((prev) => ({
        ...prev,
        messSkipCredits: [payload.credit!, ...prev.messSkipCredits],
        applyMessCredit: true,
      }));
      return {
        ok: true,
        message: "₹45 CampusCredit added to your wallet and applied to your next wave.",
      };
    },
    [selectedSite.siteId, selectedSite.type, state.messSkipCredits]
  );

  const joinWaveFromCart = useCallback(async (): Promise<{
    ok: boolean;
    waveId: string;
    message: string;
  }> => {
    if (cartCount === 0) {
      return { ok: false, waveId: activeWaveForSite.waveId, message: "Add at least one item to join the wave." };
    }
    if (!cartPricing.instamartMinCartSatisfied) {
      return {
        ok: false,
        waveId: activeWaveForSite.waveId,
        message: `Add ₹${cartPricing.instamartShortfallInr.toFixed(0)} more from Instamart to meet the ₹99 Night-Drop minimum.`,
      };
    }

    let payload: { ok?: boolean; message?: string; dineCashEarnedInr?: number; waveId?: string };
    try {
      const firstFood = state.foodCart[0];
      const res = await fetch("/api/pulse/waves/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          waveId: activeWaveForSite.waveId,
          siteId: selectedSite.siteId,
          windowTime: activeWaveForSite.windowTime,
          studentId: DEMO_STUDENT.studentId,
          restaurantId: firstFood?.item.restaurantId ?? "REST-EATRIGHT-01",
          items: state.foodCart.map((e) => ({
            itemId: e.item.itemId,
            name: e.item.name,
            quantity: e.quantity,
            unitPriceInr: e.item.priceInr,
          })),
          instamartItems: state.instamartCart.map((e) => ({
            skuId: e.sku.skuId,
            quantity: e.quantity,
          })),
          foodSubtotalInr,
          instamartSubtotalInr,
          applyMessCreditInr: cartPricing.creditsAppliedInr,
        }),
      });
      payload = (await res.json()) as typeof payload;
      if (!res.ok || !payload.ok) {
        return {
          ok: false,
          waveId: activeWaveForSite.waveId,
          message: payload.message ?? "Could not join wave.",
        };
      }
    } catch {
      return {
        ok: false,
        waveId: activeWaveForSite.waveId,
        message: "Network error while joining wave.",
      };
    }

    const appliedCredit = cartPricing.creditsAppliedInr > 0;
    const earned =
      activeWaveForSite.status === "FALLBACK_ECO" ? 0 : PRICING_RULES.DINECASH_EARNED_PER_ORDER_INR;

    setState((prev) => {
      const alreadyJoined = prev.joinedWaveIds.includes(activeWaveForSite.waveId);
      const nextWaveOrders = prev.waveOrders.map((w) =>
        w.waveId === activeWaveForSite.waveId
          ? {
              ...w,
              ordersCount: w.ordersCount + 1,
              cubbyAssignments: {
                ...w.cubbyAssignments,
                "ORD-YOU": w.cubbyAssignments["ORD-YOU"] ?? "4B",
              },
            }
          : w
      );

      // Consume a credit ONLY when credit value was actually applied to the bill.
      let creditConsumed = false;
      const nextCredits = prev.messSkipCredits.map((c) => {
        if (!creditConsumed && appliedCredit && c.status === "CREDITED") {
          creditConsumed = true;
          return { ...c, status: "REDEEMED" as const };
        }
        return c;
      });

      return {
        ...prev,
        waveOrders: nextWaveOrders,
        foodCart: [],
        instamartCart: [],
        messSkipCredits: nextCredits,
        applyMessCredit: false,
        joinedWaveIds: alreadyJoined ? prev.joinedWaveIds : [...prev.joinedWaveIds, activeWaveForSite.waveId],
        dineCashBalanceInr: fromPaise(toPaise(prev.dineCashBalanceInr) + toPaise(earned)),
        ordersCompleted: prev.ordersCompleted + 1,
        waveStreak: alreadyJoined ? prev.waveStreak : prev.waveStreak + 1,
      };
    });

    setCartOpen(false);
    return {
      ok: true,
      waveId: activeWaveForSite.waveId,
      message:
        activeWaveForSite.status === "FALLBACK_ECO"
          ? "Routed via Eco Saver solo delivery."
          : `Joined ${WAVE_DISPLAY_META[activeWaveForSite.waveId]?.label ?? activeWaveForSite.waveId}! +₹10 DineCash earned.`,
    };
  }, [
    activeWaveForSite,
    cartCount,
    cartPricing.creditsAppliedInr,
    cartPricing.instamartMinCartSatisfied,
    cartPricing.instamartShortfallInr,
    foodSubtotalInr,
    instamartSubtotalInr,
    selectedSite.siteId,
  ]);

  const toggleMemberUpiStatus = useCallback(
    async (userId: string): Promise<{ ok: boolean; message: string }> => {
      const target = state.squadSplit.members.find((m) => m.userId === userId);
      if (!target) return { ok: false, message: "Squad member not found." };
      const nextStatus = target.upiStatus === "PAID" ? "PENDING" : "PAID";

      try {
        const res = await fetch("/api/pulse/squad/split/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            splitId: state.squadSplit.splitId,
            userId,
            upiStatus: nextStatus,
          }),
        });
        const payload = (await res.json()) as { ok?: boolean; message?: string };
        if (!res.ok || !payload.ok) {
          return { ok: false, message: payload.message ?? "Could not update UPI status." };
        }
      } catch {
        return { ok: false, message: "Network error while updating UPI status." };
      }

      setState((prev) => ({
        ...prev,
        squadSplit: {
          ...prev.squadSplit,
          members: prev.squadSplit.members.map((m) =>
            m.userId === userId ? { ...m, upiStatus: nextStatus } : m
          ),
        },
      }));

      return {
        ok: true,
        message: `${target.name.replace(" (You)", "")} marked ${nextStatus}.`,
      };
    },
    [state.squadSplit]
  );

  const sendCopilotPrompt = useCallback(
    async (prompt: string): Promise<{ ok: boolean; message: string }> => {
      const trimmed = prompt.trim();
      if (!trimmed) return { ok: false, message: "Enter a request for Campus Copilot." };

      const userMsg: CopilotMessage = {
        id: `MSG-${Date.now()}-U`,
        role: "user",
        content: trimmed,
        timestampLabel: new Date().toLocaleTimeString("en-IN", {
          hour: "numeric",
          minute: "2-digit",
        }),
      };

      setState((prev) => ({
        ...prev,
        copilotMessages: [...prev.copilotMessages, userMsg],
      }));
      setCopilotSending(true);

      try {
        const res = await fetch("/api/pulse/copilot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: trimmed,
            siteId: selectedSite.siteId,
            waveId: activeWaveForSite.waveId,
            dineCashBalanceInr: state.dineCashBalanceInr,
          }),
        });
        const data = (await res.json()) as {
          reply?: CopilotMessage;
          source?: SwiggyMcpMode | "mock-fallback";
        };
        if (data.source) setMode(data.source);
        if (!res.ok || !data.reply) {
          return { ok: false, message: "Copilot could not respond right now." };
        }
        setState((prev) => ({
          ...prev,
          copilotMessages: [...prev.copilotMessages, data.reply!],
        }));
        return { ok: true, message: "MCP tool trace completed." };
      } catch {
        return { ok: false, message: "Unable to reach Campus Copilot." };
      } finally {
        setCopilotSending(false);
      }
    },
    [activeWaveForSite.waveId, selectedSite.siteId, state.dineCashBalanceInr]
  );

  const getCubbiesForRack = useCallback(
    (rackId: string, waveId: string): RackCubby[] => {
      return state.rackCubbies[rackId] ?? buildRackCubbies(rackId, waveId);
    },
    [state.rackCubbies]
  );

  const unlockCubby = useCallback(
    async (params: {
      rackId: string;
      waveId: string;
      cubbyId: string;
      otp?: string;
      qrSealToken?: string;
    }): Promise<{ ok: boolean; message: string; dineCashAwarded: number }> => {
      const currentCubbies = state.rackCubbies[params.rackId] ?? buildRackCubbies(params.rackId, params.waveId);
      const target = currentCubbies.find((c) => c.cubbyId === params.cubbyId);

      if (target && !target.tamperSealVerified) {
        return {
          ok: false,
          message: "Tamper seal alert detected. Hold pickup and contact campus support.",
          dineCashAwarded: 0,
        };
      }

      let payload: { ok?: boolean; message?: string; unlockedAt?: string };
      try {
        const res = await fetch(`/api/pulse/racks/${encodeURIComponent(params.rackId)}/unlock`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cubbyId: params.cubbyId,
            waveId: params.waveId,
            studentId: DEMO_STUDENT.studentId,
            otp: params.otp,
            qrSealToken: params.qrSealToken ?? target?.sealToken,
          }),
        });
        payload = (await res.json()) as typeof payload;
        if (!res.ok || !payload.ok) {
          return {
            ok: false,
            message: payload.message ?? "Invalid OTP or seal token. Check your pass and retry.",
            dineCashAwarded: 0,
          };
        }
      } catch {
        return {
          ok: false,
          message: "Network error while unlocking cubby.",
          dineCashAwarded: 0,
        };
      }

      const unlockedAt = payload.unlockedAt ?? new Date().toISOString();
      // Compute reward BEFORE setState so the returned value is always accurate even under React batching.
      const alreadyRewarded = state.rewardedWaveIds.includes(params.waveId);
      const dineCashAwarded = alreadyRewarded ? 0 : PRICING_RULES.DINECASH_EARNED_PER_ORDER_INR;

      setState((prev) => {
        const list = prev.rackCubbies[params.rackId] ?? buildRackCubbies(params.rackId, params.waveId);
        const alreadyRewardedPrev = prev.rewardedWaveIds.includes(params.waveId);
        return {
          ...prev,
          rackCubbies: {
            ...prev.rackCubbies,
            [params.rackId]: list.map((c) =>
              c.cubbyId === params.cubbyId ? { ...c, status: "UNLOCKED", unlockedAt } : c
            ),
          },
          rewardedWaveIds: alreadyRewardedPrev ? prev.rewardedWaveIds : [...prev.rewardedWaveIds, params.waveId],
          dineCashBalanceInr: alreadyRewardedPrev
            ? prev.dineCashBalanceInr
            : fromPaise(toPaise(prev.dineCashBalanceInr) + toPaise(PRICING_RULES.DINECASH_EARNED_PER_ORDER_INR)),
        };
      });

      return {
        ok: true,
        message:
          dineCashAwarded > 0
            ? `Cubby #${params.cubbyId} unlocked! +₹${dineCashAwarded} DineCash credited.`
            : `Cubby #${params.cubbyId} unlocked and released.`,
        dineCashAwarded,
      };
    },
    [state.rackCubbies]
  );

  const setSealTampered = useCallback((rackId: string, waveId: string, cubbyId: string, tampered: boolean) => {
    setState((prev) => {
      const list = prev.rackCubbies[rackId] ?? buildRackCubbies(rackId, waveId);
      return {
        ...prev,
        rackCubbies: {
          ...prev.rackCubbies,
          [rackId]: list.map((c) =>
            c.cubbyId === cubbyId ? { ...c, tamperSealVerified: !tampered } : c
          ),
        },
      };
    });
  }, []);

  const redeemOffer = useCallback(
    async (
      offer: DineCashOffer
    ): Promise<{ ok: boolean; message: string; voucher?: RedeemedVoucher }> => {
      if (state.dineCashBalanceInr < offer.costInr) {
        return {
          ok: false,
          message: `Need ₹${offer.costInr - state.dineCashBalanceInr} more DineCash to unlock this reward.`,
        };
      }

      let payload: { ok?: boolean; message?: string; voucher?: RedeemedVoucher; balanceInr?: number };
      try {
        const res = await fetch("/api/pulse/arena/redeem", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            offerId: offer.offerId,
            studentId: DEMO_STUDENT.studentId,
            idempotencyKey: `redeem-${DEMO_STUDENT.studentId}-${offer.offerId}`,
          }),
        });
        payload = (await res.json()) as typeof payload;
        if (!res.ok || !payload.ok || !payload.voucher) {
          return { ok: false, message: payload.message ?? "Redemption failed." };
        }
      } catch {
        return { ok: false, message: "Network error while redeeming offer." };
      }

      const nextBalance = payload.balanceInr;
      setState((prev) => ({
        ...prev,
        dineCashBalanceInr:
          typeof nextBalance === "number"
            ? nextBalance
            : fromPaise(Math.max(0, toPaise(prev.dineCashBalanceInr) - toPaise(offer.costInr))),
        redeemedVouchers: [payload.voucher!, ...prev.redeemedVouchers],
      }));

      return {
        ok: true,
        message: `Redeemed ${offer.title}! Voucher added to your wallet.`,
        voucher: payload.voucher,
      };
    },
    [state.dineCashBalanceInr]
  );

  const resetDemoState = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setState(buildInitialPersistedState());
    setWaveCountdowns(buildInitialCountdowns());
    setCartOpen(false);
  }, []);

  const value = useMemo<PulseContextValue>(
    () => ({
      hydrated,
      mode,
      sites,
      selectedSite,
      setSelectedSiteId,
      waveOrders: state.waveOrders,
      activeWaveForSite,
      getWaveById,
      waveCountdowns,
      foodCart: state.foodCart,
      instamartCart: state.instamartCart,
      cartCount,
      cartPricing,
      addFoodItem,
      decFoodItem,
      addInstamartItem,
      decInstamartItem,
      clearCart,
      messSkipCredits: state.messSkipCredits,
      availableMessCreditInr,
      applyMessCredit: state.applyMessCredit,
      setApplyMessCredit,
      skipMealSlot,
      joinWaveFromCart,
      squadSplit: state.squadSplit,
      toggleMemberUpiStatus,
      copilotMessages: state.copilotMessages,
      copilotSending,
      sendCopilotPrompt,
      getCubbiesForRack,
      unlockCubby,
      setSealTampered,
      dineCashBalanceInr: state.dineCashBalanceInr,
      ordersCompleted: state.ordersCompleted,
      waveStreak: state.waveStreak,
      redeemedVouchers: state.redeemedVouchers,
      redeemOffer,
      cartOpen,
      setCartOpen,
      resetDemoState,
    }),
    [
      activeWaveForSite,
      addFoodItem,
      addInstamartItem,
      availableMessCreditInr,
      cartCount,
      cartOpen,
      cartPricing,
      clearCart,
      copilotSending,
      decFoodItem,
      decInstamartItem,
      getCubbiesForRack,
      getWaveById,
      hydrated,
      joinWaveFromCart,
      mode,
      redeemOffer,
      resetDemoState,
      selectedSite,
      sendCopilotPrompt,
      setApplyMessCredit,
      setSealTampered,
      setSelectedSiteId,
      sites,
      skipMealSlot,
      state,
      toggleMemberUpiStatus,
      unlockCubby,
      waveCountdowns,
    ]
  );

  // Guard unused import warning for DINECASH_OFFERS
  void DINECASH_OFFERS;

  return <PulseContext.Provider value={value}>{children}</PulseContext.Provider>;
}

export function usePulse() {
  const ctx = useContext(PulseContext);
  if (!ctx) {
    throw new Error("usePulse must be used inside PulseProvider");
  }
  return ctx;
}
