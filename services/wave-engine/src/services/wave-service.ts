import { randomUUID } from "node:crypto";
import {
  PRICING_RULES,
  WAVE_RULES,
  calculateWavePricing,
  haversineDistanceKm,
  resolveWaveCloseTime,
  round2,
  toIstDateString,
  toIstIsoString,
  type DispatchWaveRequest,
  type EvaluateWaveRequest,
  type JoinWaveRequest,
  type KitchenClusterSummary,
  type WaveEvent,
  type WaveParticipantOrder,
  type WavePartnerRestaurant,
} from "@campus-pulse/contracts";
import { AppError } from "../errors.js";
import type { WaveEngineRepository, WaveRecord } from "../store/repository.js";
import type { SwiggyMcpBridge } from "./mcp-adapter.js";
import type { RackService } from "./rack-service.js";

export interface ClusterAnalysisResult {
  winningCluster: KitchenClusterSummary | null;
  candidateClusters: KitchenClusterSummary[];
}

export class WaveService {
  constructor(
    private readonly repo: WaveEngineRepository,
    private readonly rackService: RackService,
    private readonly mcpBridge: SwiggyMcpBridge
  ) {}

  async joinWave(input: JoinWaveRequest) {
    const site = this.repo.getSiteById(input.siteId);
    if (!site) {
      throw new AppError(404, "SITE_NOT_FOUND", `Campus site '${input.siteId}' was not found`);
    }
    if (!site.activeWaveWindows.includes(input.windowTime)) {
      throw new AppError(
        400,
        "INVALID_WAVE_WINDOW",
        `Window '${input.windowTime}' is not active for site '${site.siteId}'`,
        { activeWaveWindows: site.activeWaveWindows }
      );
    }

    const restaurant = this.repo.getRestaurantById(input.restaurantId);
    if (!restaurant) {
      throw new AppError(
        404,
        "RESTAURANT_NOT_FOUND",
        `Wave partner restaurant '${input.restaurantId}' was not found`
      );
    }

    // Resolve and validate optional Instamart night-drop SKUs (min cart Rs 99).
    const resolvedInstamartItems: WaveParticipantOrder["instamartItems"] = [];
    let instamartSubtotalInr = 0;
    for (const cartItem of input.instamartItems ?? []) {
      const sku = this.repo.getInstamartSkuById(cartItem.skuId);
      if (!sku) {
        throw new AppError(
          404,
          "INSTAMART_SKU_NOT_FOUND",
          `Instamart SKU '${cartItem.skuId}' was not found`
        );
      }
      if (!sku.inStock) {
        throw new AppError(
          409,
          "INSTAMART_SKU_OUT_OF_STOCK",
          `Instamart SKU '${sku.name}' is currently out of stock`
        );
      }
      resolvedInstamartItems.push({
        skuId: sku.skuId,
        name: sku.name,
        quantity: cartItem.quantity,
        unitPriceInr: sku.priceInr,
      });
      instamartSubtotalInr = round2(instamartSubtotalInr + sku.priceInr * cartItem.quantity);
    }

    if (instamartSubtotalInr > 0 && instamartSubtotalInr < PRICING_RULES.instamartMinCartInr) {
      throw new AppError(
        400,
        "INSTAMART_MIN_CART_NOT_MET",
        `Instamart add-on cart must be at least Rs ${PRICING_RULES.instamartMinCartInr} (got Rs ${instamartSubtotalInr})`,
        { minCartInr: PRICING_RULES.instamartMinCartInr, instamartSubtotalInr }
      );
    }

    const joinedAtDate = new Date();
    const joinedAtIso = toIstIsoString(joinedAtDate);
    const closeTimeDate = resolveWaveCloseTime(input.windowTime, joinedAtDate);
    const windowDate = toIstDateString(closeTimeDate);

    // Resolve and validate menu items against the authoritative restaurant catalog.
    const menuById = new Map(restaurant.menu.map((m) => [m.itemId, m]));
    const resolvedItems = input.items.map((item) => {
      const menuItem = menuById.get(item.itemId);
      if (!menuItem) {
        throw new AppError(
          400,
          "MENU_ITEM_NOT_FOUND",
          `Menu item '${item.itemId}' does not exist at restaurant '${restaurant.restaurantId}'`
        );
      }
      return {
        itemId: menuItem.itemId,
        name: menuItem.name,
        quantity: item.quantity,
        unitPriceInr: menuItem.priceInr,
      };
    });

    let waveRecord = this.repo.findWaveBySiteWindow(site.siteId, windowDate, input.windowTime);
    let createdWave = false;

    if (!waveRecord) {
      const shortSite = site.siteId.replace(/^SITE-/, "");
      const waveId = `WAVE-${shortSite}-${windowDate.replaceAll("-", "")}-${input.windowTime.replace(":", "")}`;
      waveRecord = {
        wave: {
          waveId,
          siteId: site.siteId,
          windowTime: input.windowTime,
          status: "OPEN",
          ordersCount: 0,
          minBatch: WAVE_RULES.minBatch,
          targetBatch: WAVE_RULES.targetBatch,
          restaurantIds: [],
          cubbyAssignments: {},
        },
        windowDate,
        closeTimeIso: toIstIsoString(closeTimeDate),
        createdAt: joinedAtIso,
        updatedAt: joinedAtIso,
        lockedAt: null,
        dispatchedAt: null,
        riderId: null,
        fallbackReason: null,
        clusterDistanceKm: null,
      };
      this.repo.saveWave(waveRecord);
      createdWave = true;

      const openEvent: WaveEvent = {
        eventId: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
        waveId,
        type: "WAVE_OPENED",
        message: `Wave ${waveId} opened for ${site.name} (${input.windowTime}).`,
        payload: { siteId: site.siteId, windowTime: input.windowTime, closeTimeIso: waveRecord.closeTimeIso },
        emittedAt: joinedAtIso,
      };
      this.repo.appendEvent(openEvent);
      await this.mcpBridge.publishWaveEvent(openEvent);
    }

    if (waveRecord.wave.status !== "OPEN") {
      throw new AppError(
        409,
        "WAVE_NOT_OPEN",
        `Wave '${waveRecord.wave.waveId}' is in status '${waveRecord.wave.status}' and cannot accept new orders`
      );
    }

    if (joinedAtDate.getTime() > Date.parse(waveRecord.closeTimeIso)) {
      throw new AppError(
        409,
        "WAVE_WINDOW_CLOSED",
        `Wave '${waveRecord.wave.waveId}' closed at ${waveRecord.closeTimeIso}`
      );
    }

    const existingOrders = this.repo.listOrdersByWave(waveRecord.wave.waveId);
    if (existingOrders.some((o) => o.studentId === input.studentId)) {
      throw new AppError(
        409,
        "DUPLICATE_WAVE_ORDER",
        `Student '${input.studentId}' already has an order in wave '${waveRecord.wave.waveId}'`
      );
    }

    // Validate requested Mess-Skip credit against real unexpired CREDITED ledger entries.
    let appliedCreditInr = 0;
    const requestedCredit = round2(Math.max(0, input.applyMessCreditInr ?? 0));
    const creditsToRedeem: Array<{ entry: ReturnType<WaveEngineRepository["listMessSkipCreditsByStudent"]>[number] }> = [];
    if (requestedCredit > 0) {
      const nowMs = joinedAtDate.getTime();
      const eligibleCredits = this.repo
        .listMessSkipCreditsByStudent(input.studentId)
        .filter((c) => c.status === "CREDITED" && nowMs < Date.parse(c.expiresAt))
        .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
      for (const credit of eligibleCredits) {
        if (appliedCreditInr >= requestedCredit) break;
        creditsToRedeem.push({ entry: credit });
        appliedCreditInr = round2(appliedCreditInr + credit.studentCreditInr);
      }
      if (appliedCreditInr < requestedCredit) {
        throw new AppError(
          422,
          "INSUFFICIENT_MESS_CREDIT",
          `Requested Rs ${requestedCredit} Mess-Skip credit but only Rs ${appliedCreditInr} is available`
        );
      }
      appliedCreditInr = requestedCredit;
    }

    const foodSubtotalInr = round2(
      resolvedItems.reduce((sum, item) => sum + item.unitPriceInr * item.quantity, 0)
    );
    const pricing = calculateWavePricing({
      foodSubtotalInr,
      instamartSubtotalInr,
      mode: "WAVE",
      applyMessCreditInr: appliedCreditInr,
      ordersCount: 1,
    });

    for (const { entry } of creditsToRedeem) {
      this.repo.saveMessSkipCredit({
        ...entry,
        status: "REDEEMED",
        redeemedAt: joinedAtIso,
      });
    }

    const orderId = `ORD-${randomUUID().slice(0, 8).toUpperCase()}`;
    const order: WaveParticipantOrder = {
      orderId,
      waveId: waveRecord.wave.waveId,
      siteId: site.siteId,
      studentId: input.studentId,
      studentName: input.studentName ?? `Student ${input.studentId}`,
      roomNumber: input.roomNumber,
      restaurantId: restaurant.restaurantId,
      items: resolvedItems,
      instamartItems: resolvedInstamartItems,
      pricing,
      routing: "WAVE",
      joinedAt: joinedAtIso,
    };
    this.repo.saveOrder(order);

    const allOrders = this.repo.listOrdersByWave(waveRecord.wave.waveId);
    const restaurantIds = Array.from(new Set(allOrders.map((o) => o.restaurantId)));
    const updatedWave: WaveRecord = {
      ...waveRecord,
      updatedAt: joinedAtIso,
      wave: {
        ...waveRecord.wave,
        ordersCount: allOrders.length,
        restaurantIds,
      },
    };
    this.repo.saveWave(updatedWave);

    const joinedEvent: WaveEvent = {
      eventId: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
      waveId: updatedWave.wave.waveId,
      type: "ORDER_JOINED",
      message: `${order.studentName} joined wave ${updatedWave.wave.waveId} (${updatedWave.wave.ordersCount}/${WAVE_RULES.minBatch} min batch).`,
      payload: {
        orderId,
        studentId: order.studentId,
        restaurantId: order.restaurantId,
        ordersCount: updatedWave.wave.ordersCount,
        neededForUnlock: Math.max(0, WAVE_RULES.minBatch - updatedWave.wave.ordersCount),
      },
      emittedAt: joinedAtIso,
    };
    this.repo.appendEvent(joinedEvent);
    await this.mcpBridge.publishWaveEvent(joinedEvent);

    return {
      createdWave,
      wave: updatedWave.wave,
      order,
      closeTimeIso: updatedWave.closeTimeIso,
      neededForUnlock: Math.max(0, WAVE_RULES.minBatch - updatedWave.wave.ordersCount),
      targetProgressRatio: round2(updatedWave.wave.ordersCount / WAVE_RULES.targetBatch),
    };
  }

  getActiveWaves(
    siteId: string,
    opts: { nowIso?: string; includeFallback?: boolean } = {}
  ) {
    const site = this.repo.getSiteById(siteId);
    if (!site) {
      throw new AppError(404, "SITE_NOT_FOUND", `Campus site '${siteId}' was not found`);
    }

    const nowDate = opts.nowIso ? new Date(opts.nowIso) : new Date();
    const nowMs = nowDate.getTime();
    if (Number.isNaN(nowMs)) {
      throw new AppError(400, "INVALID_TIMESTAMP", "Invalid 'now' query parameter");
    }
    const records = this.repo.listWavesBySite(siteId).filter((r) => {
      if (r.wave.status === "RACK_DROPPED") return false;
      if (opts.includeFallback) return true;
      return r.wave.status !== "FALLBACK_ECO";
    });

    const rackOverview = this.rackService.getRackOverview(site.gateRackId);
    const activeWaves = records.map((record) => {
      const closeMs = Date.parse(record.closeTimeIso);
      const secondsToClose = Math.max(0, Math.round((closeMs - nowMs) / 1000));
      const secondsToNudge = Math.max(0, secondsToClose - WAVE_RULES.nudgeLeadMinutes * 60);
      const nudgeRequired =
        record.wave.status === "OPEN" &&
        record.wave.ordersCount < WAVE_RULES.minBatch &&
        secondsToClose <= WAVE_RULES.nudgeLeadMinutes * 60;

      return {
        ...record.wave,
        windowDate: record.windowDate,
        closeTimeIso: record.closeTimeIso,
        secondsToClose,
        secondsToNudge,
        nudgeRequired,
        neededForUnlock: Math.max(0, WAVE_RULES.minBatch - record.wave.ordersCount),
        batchMultiplier: record.wave.ordersCount,
        fallbackReason: record.fallbackReason,
        clusterDistanceKm: record.clusterDistanceKm,
      };
    });

    const upcomingWindows = site.activeWaveWindows.map((windowTime) => {
      const closeDate = resolveWaveCloseTime(windowTime, nowDate);
      const windowDate = toIstDateString(closeDate);
      const existing = records.find(
        (r) => r.windowDate === windowDate && r.wave.windowTime === windowTime
      );
      return {
        windowTime,
        windowDate,
        closeTimeIso: toIstIsoString(closeDate),
        secondsToClose: Math.max(0, Math.round((closeDate.getTime() - nowMs) / 1000)),
        waveId: existing?.wave.waveId ?? null,
        status: existing?.wave.status ?? "OPEN",
        ordersCount: existing?.wave.ordersCount ?? 0,
      };
    });

    return {
      site,
      rackAvailability: rackOverview.capacity,
      pricingRules: PRICING_RULES,
      waveRules: WAVE_RULES,
      evaluatedAt: toIstIsoString(nowDate),
      activeWaves,
      upcomingWindows,
    };
  }

  getWaveDetail(waveId: string) {
    const record = this.repo.getWaveById(waveId);
    if (!record) {
      throw new AppError(404, "WAVE_NOT_FOUND", `Wave '${waveId}' was not found`);
    }
    const orders = this.repo.listOrdersByWave(waveId);
    const events = this.repo.listEventsByWave(waveId);
    const clusterAnalysis = this.analyzeKitchenClusters(orders);
    return {
      wave: record.wave,
      metadata: {
        windowDate: record.windowDate,
        closeTimeIso: record.closeTimeIso,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        lockedAt: record.lockedAt,
        dispatchedAt: record.dispatchedAt,
        riderId: record.riderId,
        fallbackReason: record.fallbackReason,
        clusterDistanceKm: record.clusterDistanceKm,
      },
      orders,
      events,
      clusterAnalysis,
    };
  }

  async evaluateWave(waveId: string, input: EvaluateWaveRequest) {
    const record = this.repo.getWaveById(waveId);
    if (!record) {
      throw new AppError(404, "WAVE_NOT_FOUND", `Wave '${waveId}' was not found`);
    }

    const evaluatedAtDate = input.evaluatedAt ? new Date(input.evaluatedAt) : new Date();
    if (Number.isNaN(evaluatedAtDate.getTime())) {
      throw new AppError(400, "INVALID_TIMESTAMP", "Invalid 'evaluatedAt' timestamp");
    }
    const evaluatedAtIso = toIstIsoString(evaluatedAtDate);

    if (record.wave.status !== "OPEN") {
      return {
        waveId,
        alreadyEvaluated: true,
        transitioned: false,
        action: "NOOP" as const,
        wave: record.wave,
        eventsEmitted: [] as WaveEvent[],
      };
    }

    const minutesRemaining =
      typeof input.minutesRemaining === "number"
        ? input.minutesRemaining
        : input.evaluatedAt
          ? (Date.parse(record.closeTimeIso) - evaluatedAtDate.getTime()) / 60_000
          : 0;

    const orders = this.repo.listOrdersByWave(waveId);

    // Pre-nudge window (> T-5 min)
    if (minutesRemaining > WAVE_RULES.nudgeLeadMinutes) {
      return {
        waveId,
        alreadyEvaluated: false,
        transitioned: false,
        action: "WAIT" as const,
        minutesRemaining: round2(minutesRemaining),
        wave: record.wave,
        eventsEmitted: [] as WaveEvent[],
      };
    }

    // T-5 nudge check (0 < T <= 5) — deduplicated per wave
    if (minutesRemaining > 0) {
      const existingEvents = this.repo.listEventsByWave(waveId);
      if (orders.length < WAVE_RULES.minBatch) {
        const needed = WAVE_RULES.minBatch - orders.length;
        const alreadyNudged = existingEvents.some((e) => e.type === "NUDGE_FLOORMATES");
        if (alreadyNudged) {
          return {
            waveId,
            alreadyEvaluated: true,
            transitioned: false,
            action: "NUDGE_FLOORMATES" as const,
            neededOrders: needed,
            minutesRemaining: round2(minutesRemaining),
            wave: record.wave,
            eventsEmitted: [] as WaveEvent[],
          };
        }
        const nudgeEvent: WaveEvent = {
          eventId: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
          waveId,
          type: "NUDGE_FLOORMATES",
          message: `Only ${orders.length} order(s) in wave ${waveId} at T-${round2(minutesRemaining)} min. Nudge floormates for ${needed} more to unlock Rs 0 delivery!`,
          payload: {
            ordersCount: orders.length,
            minBatch: WAVE_RULES.minBatch,
            neededOrders: needed,
            minutesRemaining: round2(minutesRemaining),
          },
          emittedAt: evaluatedAtIso,
        };
        this.repo.appendEvent(nudgeEvent);
        await this.mcpBridge.publishWaveEvent(nudgeEvent);

        return {
          waveId,
          alreadyEvaluated: false,
          transitioned: false,
          action: "NUDGE_FLOORMATES" as const,
          neededOrders: needed,
          minutesRemaining: round2(minutesRemaining),
          wave: record.wave,
          eventsEmitted: [nudgeEvent],
        };
      }

      const alreadyMet = existingEvents.some((e) => e.type === "WAVE_THRESHOLD_MET");
      if (alreadyMet) {
        return {
          waveId,
          alreadyEvaluated: true,
          transitioned: false,
          action: "READY_TO_LOCK" as const,
          minutesRemaining: round2(minutesRemaining),
          wave: record.wave,
          eventsEmitted: [] as WaveEvent[],
        };
      }
      const readyEvent: WaveEvent = {
        eventId: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
        waveId,
        type: "WAVE_THRESHOLD_MET",
        message: `Wave ${waveId} met the 3.0x batch gate (${orders.length} orders) ahead of cutoff.`,
        payload: { ordersCount: orders.length, minutesRemaining: round2(minutesRemaining) },
        emittedAt: evaluatedAtIso,
      };
      this.repo.appendEvent(readyEvent);
      await this.mcpBridge.publishWaveEvent(readyEvent);

      return {
        waveId,
        alreadyEvaluated: false,
        transitioned: false,
        action: "READY_TO_LOCK" as const,
        minutesRemaining: round2(minutesRemaining),
        wave: record.wave,
        eventsEmitted: [readyEvent],
      };
    }

    // T-0 Hard 3.0x Minimum Wave-Unlock Gate
    if (orders.length < WAVE_RULES.minBatch) {
      return this.transitionToFallbackEco(record, orders, evaluatedAtIso, "SUB_SCALE_BATCH");
    }

    const clusterAnalysis = this.analyzeKitchenClusters(orders);
    const winner = clusterAnalysis.winningCluster;
    if (!winner || winner.coveredOrderCount < WAVE_RULES.minBatch) {
      return this.transitionToFallbackEco(
        record,
        orders,
        evaluatedAtIso,
        "INSUFFICIENT_CLUSTERED_ORDERS",
        clusterAnalysis
      );
    }

    const allowedRestaurants = new Set(winner.restaurantIds);
    const previousOrdersSnapshot = orders.map((o) => ({ ...o }));
    const excludedOrders: WaveParticipantOrder[] = [];
    const includedOrders: WaveParticipantOrder[] = [];

    for (const order of orders) {
      if (allowedRestaurants.has(order.restaurantId)) {
        includedOrders.push(order);
      } else {
        excludedOrders.push(order);
        const ecoPricing = calculateWavePricing({
          foodSubtotalInr: order.pricing.foodSubtotalInr,
          instamartSubtotalInr: order.pricing.instamartSubtotalInr,
          mode: "FALLBACK_ECO",
          applyMessCreditInr: order.pricing.creditsAppliedInr,
          ordersCount: 1,
        });
        this.repo.saveOrder({
          ...order,
          routing: "FALLBACK_ECO",
          routingReason: "OUTSIDE_2KM_OR_2_KITCHEN_CAP",
          pricing: ecoPricing,
        });
      }
    }

    const lockedRecord: WaveRecord = {
      ...record,
      updatedAt: evaluatedAtIso,
      lockedAt: evaluatedAtIso,
      fallbackReason: null,
      clusterDistanceKm: winner.pairwiseDistanceKm,
      wave: {
        ...record.wave,
        status: "LOCKED",
        ordersCount: includedOrders.length,
        restaurantIds: winner.restaurantIds,
      },
    };
    this.repo.saveWave(lockedRecord);

    let assignedCubbies: Awaited<ReturnType<RackService["assignRackCubbies"]>> | null = null;
    if (input.autoAssignCubbies !== false) {
      const site = this.repo.getSiteById(record.wave.siteId);
      if (site) {
        try {
          assignedCubbies = await this.rackService.assignRackCubbies(site.gateRackId, {
            waveId,
            orderIds: includedOrders.map((o) => o.orderId),
            assignedAt: evaluatedAtIso,
            tamperSealVerified: false,
          });
        } catch (err) {
          // Roll back wave and order routing if cubby assignment fails.
          this.repo.saveWave(record);
          for (const prev of previousOrdersSnapshot) {
            this.repo.saveOrder(prev);
          }
          throw err;
        }
      }
    }

    const eventsEmitted: WaveEvent[] = [];
    const lockEvent: WaveEvent = {
      eventId: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
      waveId,
      type: "WAVE_LOCKED",
      message: `Wave ${waveId} locked with ${includedOrders.length} orders across ${winner.restaurantIds.length} adjacent kitchen(s) (${winner.pairwiseDistanceKm} km apart).`,
      payload: {
        ordersCount: includedOrders.length,
        excludedEcoCount: excludedOrders.length,
        restaurantIds: winner.restaurantIds,
        pairwiseDistanceKm: winner.pairwiseDistanceKm,
      },
      emittedAt: evaluatedAtIso,
    };
    this.repo.appendEvent(lockEvent);
    await this.mcpBridge.publishWaveEvent(lockEvent);
    eventsEmitted.push(lockEvent);

    const refreshed = this.repo.getWaveById(waveId) ?? lockedRecord;
    return {
      waveId,
      alreadyEvaluated: false,
      transitioned: true,
      action: "WAVE_LOCKED" as const,
      minutesRemaining: round2(minutesRemaining),
      wave: refreshed.wave,
      clusterAnalysis,
      excludedFallbackOrderIds: excludedOrders.map((o) => o.orderId),
      rackAllocation: assignedCubbies,
      eventsEmitted,
    };
  }

  async dispatchWave(waveId: string, input: DispatchWaveRequest) {
    const record = this.repo.getWaveById(waveId);
    if (!record) {
      throw new AppError(404, "WAVE_NOT_FOUND", `Wave '${waveId}' was not found`);
    }
    if (record.wave.status !== "LOCKED") {
      throw new AppError(
        409,
        "WAVE_NOT_LOCKED",
        `Only LOCKED waves can be dispatched (current status: '${record.wave.status}')`
      );
    }

    const dispatchedAt = input.dispatchedAt ?? toIstIsoString(new Date());
    const updated: WaveRecord = {
      ...record,
      updatedAt: dispatchedAt,
      dispatchedAt,
      riderId: input.riderId ?? record.riderId ?? "RIDER-CAMPUS-01",
      wave: {
        ...record.wave,
        status: "DISPATCHED",
      },
    };
    this.repo.saveWave(updated);

    const event: WaveEvent = {
      eventId: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
      waveId,
      type: "WAVE_DISPATCHED",
      message: `Wave ${waveId} dispatched via rider ${updated.riderId}.`,
      payload: { riderId: updated.riderId, ordersCount: updated.wave.ordersCount },
      emittedAt: dispatchedAt,
    };
    this.repo.appendEvent(event);
    await this.mcpBridge.publishWaveEvent(event);

    return {
      wave: updated.wave,
      riderId: updated.riderId,
      dispatchedAt,
    };
  }

  /**
   * Computes optimal <= 2 adjacent kitchen clusters within 2.0 km pairwise Haversine distance.
   * Maximizes covered orders, then minimizes kitchen distance, then maximizes order subtotal.
   */
  analyzeKitchenClusters(orders: WaveParticipantOrder[]): ClusterAnalysisResult {
    const restaurantMap = new Map<string, WavePartnerRestaurant>();
    const ordersByRestaurant = new Map<string, WaveParticipantOrder[]>();

    for (const order of orders) {
      const rest = this.repo.getRestaurantById(order.restaurantId);
      if (!rest) continue;
      restaurantMap.set(rest.restaurantId, rest);
      const list = ordersByRestaurant.get(rest.restaurantId) ?? [];
      list.push(order);
      ordersByRestaurant.set(rest.restaurantId, list);
    }

    const restaurants = Array.from(restaurantMap.values());
    const candidates: KitchenClusterSummary[] = [];

    // 1-kitchen clusters
    for (const r of restaurants) {
      const covered = ordersByRestaurant.get(r.restaurantId) ?? [];
      candidates.push({
        restaurantIds: [r.restaurantId],
        restaurantNames: [r.name],
        pairwiseDistanceKm: 0,
        coveredOrderCount: covered.length,
        subtotalInr: round2(covered.reduce((s, o) => s + o.pricing.subtotalInr, 0)),
        withinConstraints: true,
      });
    }

    // 2-kitchen clusters within WAVE_RULES.maxKitchenDistanceKm (2.0 km)
    for (let i = 0; i < restaurants.length; i += 1) {
      for (let j = i + 1; j < restaurants.length; j += 1) {
        const a = restaurants[i]!;
        const b = restaurants[j]!;
        const distanceKm = haversineDistanceKm(a.geo, b.geo);
        const covered = [
          ...(ordersByRestaurant.get(a.restaurantId) ?? []),
          ...(ordersByRestaurant.get(b.restaurantId) ?? []),
        ];
        candidates.push({
          restaurantIds: [a.restaurantId, b.restaurantId],
          restaurantNames: [a.name, b.name],
          pairwiseDistanceKm: distanceKm,
          coveredOrderCount: covered.length,
          subtotalInr: round2(covered.reduce((s, o) => s + o.pricing.subtotalInr, 0)),
          withinConstraints: distanceKm <= WAVE_RULES.maxKitchenDistanceKm,
        });
      }
    }

    const valid = candidates
      .filter((c) => c.withinConstraints && c.restaurantIds.length <= WAVE_RULES.maxKitchensPerWave)
      .sort((a, b) => {
        if (b.coveredOrderCount !== a.coveredOrderCount) return b.coveredOrderCount - a.coveredOrderCount;
        if (a.pairwiseDistanceKm !== b.pairwiseDistanceKm) return a.pairwiseDistanceKm - b.pairwiseDistanceKm;
        if (b.subtotalInr !== a.subtotalInr) return b.subtotalInr - a.subtotalInr;
        return a.restaurantIds.length - b.restaurantIds.length;
      });

    return {
      winningCluster: valid[0] ?? null,
      candidateClusters: candidates,
    };
  }

  private async transitionToFallbackEco(
    record: WaveRecord,
    orders: WaveParticipantOrder[],
    evaluatedAtIso: string,
    reason: "SUB_SCALE_BATCH" | "INSUFFICIENT_CLUSTERED_ORDERS",
    clusterAnalysis?: ClusterAnalysisResult
  ) {
    for (const order of orders) {
      const ecoPricing = calculateWavePricing({
        foodSubtotalInr: order.pricing.foodSubtotalInr,
        instamartSubtotalInr: order.pricing.instamartSubtotalInr,
        mode: "FALLBACK_ECO",
        applyMessCreditInr: order.pricing.creditsAppliedInr,
        ordersCount: 1,
      });
      this.repo.saveOrder({
        ...order,
        routing: "FALLBACK_ECO",
        routingReason: reason,
        pricing: ecoPricing,
      });
    }

    const fallbackRecord: WaveRecord = {
      ...record,
      updatedAt: evaluatedAtIso,
      fallbackReason: reason,
      wave: {
        ...record.wave,
        status: "FALLBACK_ECO",
      },
    };
    this.repo.saveWave(fallbackRecord);

    const fallbackEvent: WaveEvent = {
      eventId: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
      waveId: record.wave.waveId,
      type: "FALLBACK_ECO_TRIGGERED",
      message: `Wave ${record.wave.waveId} triggered FALLBACK_ECO (${reason}) with ${orders.length} order(s). Routed to Eco Saver/Toing.`,
      payload: {
        ordersCount: orders.length,
        minBatch: WAVE_RULES.minBatch,
        reason,
        fallbackProvider: "ECO_SAVER_TOING",
      },
      emittedAt: evaluatedAtIso,
    };
    this.repo.appendEvent(fallbackEvent);
    await this.mcpBridge.publishWaveEvent(fallbackEvent);

    return {
      waveId: record.wave.waveId,
      alreadyEvaluated: false,
      transitioned: true,
      action: "FALLBACK_ECO" as const,
      fallbackReason: reason,
      fallbackProvider: "ECO_SAVER_TOING",
      wave: fallbackRecord.wave,
      clusterAnalysis,
      eventsEmitted: [fallbackEvent],
    };
  }
}
