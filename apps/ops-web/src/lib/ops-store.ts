import {
  MESS_SKIP_RULES,
  WAVE_RULES,
  calculateWavePricing,
  toIstDateString,
  toIstIsoString,
  type CampusSite,
  type InstamartSku,
  type MessSkipLedgerEntry,
  type WaveEvent,
  type WaveParticipantOrder,
  type WavePartnerRestaurant,
} from "@campus-pulse/contracts";
import { getDefaultDropProofUrl, getOpsEnv } from "./env";
import {
  CAMPUS_SITES,
  INSTAMART_NIGHT_DROP_SKUS,
  WAVE_PARTNER_RESTAURANTS,
  buildSponsorCapexSummary,
  createEatRightWellnessMetrics,
  createGateCongestionMetrics,
  createInitialMessSkipLedger,
  createInitialRacksAndWaves,
  createInitialRiderEarnings,
  createInitialSponsorSlots,
  recomputeRackCapacity,
} from "./fixtures";
import {
  statusToPrepStage,
  type ConnectionStatus,
  type MessSkipAdminLedger,
  type OpsBootstrapPayload,
  type OpsRackOverview,
  type OpsWaveDetail,
  type RiderEarningsComparison,
  type SealToggleBody,
  type SponsorCapexSummary,
  type SponsorSlot,
  type SponsorSlotToggleBody,
  type TransitionWaveBody,
  type VerifyQrBody,
} from "./types";
import { waveClient, type UpstreamWaveDetailResponse } from "./wave-client";

export interface StoreActionError {
  ok: false;
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}

export interface StoreActionSuccess<T> {
  ok: true;
  data: T;
  connectionStatus: ConnectionStatus;
  fallbackReason: string | null;
}

export type StoreActionResult<T> = StoreActionSuccess<T> | StoreActionError;

interface OpsStoreState {
  connectionStatus: ConnectionStatus;
  hasConnectedLive: boolean;
  lastSyncedAt: string;
  fallbackReason: string | null;
  lastErrorAt: string | null;
  sites: CampusSite[];
  restaurants: WavePartnerRestaurant[];
  instamartSkus: InstamartSku[];
  wavesById: Map<string, OpsWaveDetail>;
  racksById: Record<string, OpsRackOverview>;
  riderEarnings: RiderEarningsComparison;
  liveMessCredits: MessSkipLedgerEntry[];
  messSkipLedger: MessSkipAdminLedger;
  sponsorSlots: SponsorSlot[];
  inFlightWaveIds: Set<string>;
}

declare global {
  var __campusPulseOpsStore: OpsStoreState | undefined;
}

function buildFreshStoreState(): OpsStoreState {
  const now = new Date();
  const { waves, racks } = createInitialRacksAndWaves(now);
  const wavesById = new Map<string, OpsWaveDetail>();
  for (const w of waves) {
    wavesById.set(w.wave.waveId, w);
  }
  return {
    connectionStatus: "STANDALONE_MOCK",
    hasConnectedLive: false,
    lastSyncedAt: toIstIsoString(now),
    fallbackReason: null,
    lastErrorAt: null,
    sites: [...CAMPUS_SITES],
    restaurants: [...WAVE_PARTNER_RESTAURANTS],
    instamartSkus: [...INSTAMART_NIGHT_DROP_SKUS],
    wavesById,
    racksById: racks,
    riderEarnings: createInitialRiderEarnings(),
    liveMessCredits: [],
    messSkipLedger: createInitialMessSkipLedger(now),
    sponsorSlots: createInitialSponsorSlots(),
    inFlightWaveIds: new Set<string>(),
  };
}

function getState(): OpsStoreState {
  if (!globalThis.__campusPulseOpsStore) {
    globalThis.__campusPulseOpsStore = buildFreshStoreState();
  }
  return globalThis.__campusPulseOpsStore;
}

function markDegraded(state: OpsStoreState, reason: string) {
  state.connectionStatus = "DEGRADED_FALLBACK";
  state.fallbackReason = reason;
  state.lastErrorAt = toIstIsoString(new Date());
}

function upsertWaveFromUpstream(
  state: OpsStoreState,
  upstream: UpstreamWaveDetailResponse
): OpsWaveDetail {
  const existing = state.wavesById.get(upstream.wave.waveId);
  const merged: OpsWaveDetail = {
    wave: upstream.wave,
    metadata: upstream.metadata,
    orders: upstream.orders,
    events: upstream.events,
    clusterAnalysis: upstream.clusterAnalysis,
    prepStage: statusToPrepStage(upstream.wave.status),
    sealedOrderIds: existing?.sealedOrderIds ?? [],
    pickedBagOrderIds: existing?.pickedBagOrderIds ?? [],
    qrVerifiedRackId: existing?.qrVerifiedRackId ?? null,
    qrVerifiedAt: existing?.qrVerifiedAt ?? null,
    dropProofPreviewUrl: existing?.dropProofPreviewUrl ?? null,
    remoteDropPhotoUrl: existing?.remoteDropPhotoUrl ?? null,
    droppedAt:
      existing?.droppedAt ??
      (upstream.wave.status === "RACK_DROPPED" ? upstream.metadata.updatedAt : null),
  };
  state.wavesById.set(upstream.wave.waveId, merged);
  return merged;
}

function buildPayload(state: OpsStoreState, selectedSiteId?: string): OpsBootstrapPayload {
  const env = getOpsEnv();
  const validSiteId =
    selectedSiteId && state.sites.some((s) => s.siteId === selectedSiteId)
      ? selectedSiteId
      : state.sites[0]?.siteId ?? "SITE-HOSTEL-B";

  const waves = Array.from(state.wavesById.values()).sort((a, b) => {
    if (a.wave.siteId !== b.wave.siteId) {
      return a.wave.siteId.localeCompare(b.wave.siteId);
    }
    return a.wave.windowTime.localeCompare(b.wave.windowTime);
  });

  return {
    connectionStatus: state.connectionStatus,
    mcpMode: env.mcpMode,
    standaloneOnly: env.opsStandaloneOnly,
    waveEngineUrl: env.waveEngineUrl,
    lastSyncedAt: state.lastSyncedAt,
    fallbackReason: state.fallbackReason,
    lastErrorAt: state.lastErrorAt,
    selectedSiteId: validSiteId,
    sites: state.sites,
    restaurants: state.restaurants,
    instamartSkus: state.instamartSkus,
    waves,
    racks: state.racksById,
    riderEarnings: state.riderEarnings,
    gateCongestion: createGateCongestionMetrics(state.racksById),
    eatRightWellness: createEatRightWellnessMetrics(waves),
    messSkipLedger: state.messSkipLedger,
    sponsorCapex: buildSponsorCapexSummary(state.sponsorSlots),
  };
}

export async function bootstrapOps(
  requestedSiteId?: string
): Promise<OpsBootstrapPayload> {
  const state = getState();
  const env = getOpsEnv();
  const nowIso = toIstIsoString(new Date());

  if (env.opsStandaloneOnly) {
    state.connectionStatus = "STANDALONE_MOCK";
    state.fallbackReason = null;
    state.lastSyncedAt = nowIso;
    return buildPayload(state, requestedSiteId);
  }

  const health = await waveClient.checkHealth();
  if (!health.ok || !health.data || typeof health.data !== "object" || health.data.status !== "ok") {
    const reason = !health.ok
      ? health.message
      : "Wave engine returned invalid/unhealthy health payload";
    if (env.mcpMode === "live" || state.hasConnectedLive) {
      markDegraded(state, reason);
    } else {
      state.connectionStatus = "STANDALONE_MOCK";
      state.fallbackReason = null;
    }
    return buildPayload(state, requestedSiteId);
  }

  state.hasConnectedLive = true;

  const [sitesRes, catalogRes, creditsRes] = await Promise.all([
    waveClient.getSites(),
    waveClient.getCatalog(),
    waveClient.getStudentMessCredits("STU-101"),
  ]);

  if (!sitesRes.ok) {
    markDegraded(state, sitesRes.message);
    return buildPayload(state, requestedSiteId);
  }

  state.sites = sitesRes.data.sites;
  if (catalogRes.ok) {
    state.restaurants = catalogRes.data.restaurants;
    state.instamartSkus = catalogRes.data.instamartNightDropSkus;
  }
  if (creditsRes.ok) {
    state.liveMessCredits = creditsRes.data.credits;
    state.messSkipLedger = createInitialMessSkipLedger(new Date(), state.liveMessCredits);
  }

  const activeResponses = await Promise.all(
    state.sites.map(async (site) => ({
      site,
      active: await waveClient.getActiveWaves(site.siteId, true),
      rack: await waveClient.getRack(site.gateRackId),
    }))
  );

  let degradedError: string | null = null;
  const liveWaveIds: string[] = [];

  for (const item of activeResponses) {
    if (item.rack.ok) {
      state.racksById[item.rack.data.rackId] = item.rack.data;
    } else if (item.rack.kind !== "DOMAIN_ERROR") {
      degradedError = item.rack.message;
    }

    if (item.active.ok) {
      for (const w of item.active.data.activeWaves) {
        liveWaveIds.push(w.waveId);
      }
    } else if (item.active.kind !== "DOMAIN_ERROR") {
      degradedError = item.active.message;
    }
  }

  const liveWaveIdSet = new Set(liveWaveIds);
  const waveDetails = await Promise.all(
    liveWaveIds.map((waveId) => waveClient.getWaveDetail(waveId))
  );

  for (const detailRes of waveDetails) {
    if (detailRes.ok) {
      upsertWaveFromUpstream(state, detailRes.data);
    } else if (detailRes.kind !== "DOMAIN_ERROR") {
      degradedError = detailRes.message;
    }
  }

  if (degradedError) {
    markDegraded(state, degradedError);
  } else {
    // Prune standalone-only mock wave IDs when live Port 4001 sync succeeds
    // so UI/actions never send non-existent mock waveIds to Port 4001.
    for (const existingId of Array.from(state.wavesById.keys())) {
      if (!liveWaveIdSet.has(existingId)) {
        state.wavesById.delete(existingId);
      }
    }
    state.connectionStatus = "LIVE_WAVE_ENGINE";
    state.fallbackReason = null;
    state.lastSyncedAt = nowIso;
  }

  return buildPayload(state, requestedSiteId);
}

function shouldAttemptUpstream(state: OpsStoreState): boolean {
  const env = getOpsEnv();
  if (env.opsStandaloneOnly) return false;
  return (
    state.connectionStatus === "LIVE_WAVE_ENGINE" ||
    state.hasConnectedLive ||
    env.mcpMode === "live"
  );
}

function applyLocalLock(state: OpsStoreState, detail: OpsWaveDetail, nowIso: string): StoreActionResult<OpsWaveDetail> {
  if (detail.wave.status !== "OPEN") {
    return {
      ok: false,
      statusCode: 409,
      code: "WAVE_NOT_OPEN",
      message: `Only OPEN waves can be locked (current status: '${detail.wave.status}')`,
    };
  }

  if (detail.orders.length < WAVE_RULES.minBatch) {
    return {
      ok: false,
      statusCode: 409,
      code: "INSUFFICIENT_ORDERS",
      message: `Minimum ${WAVE_RULES.minBatch} orders required to lock wave (currently ${detail.orders.length})`,
    };
  }

  const site = state.sites.find((s) => s.siteId === detail.wave.siteId);
  const rack = site ? state.racksById[site.gateRackId] : undefined;
  const cubbyAssignments: Record<string, string> = { ...detail.wave.cubbyAssignments };

  if (rack) {
    const freeSlots = rack.cubbies.filter(
      (c) => c.status === "AVAILABLE" || c.status === "UNLOCKED"
    );
    const updatedOrders = detail.orders.map((order) => {
      if (order.cubbyId && cubbyAssignments[order.orderId]) return order;
      const existingMapped = rack.cubbies.find((c) => c.orderId === order.orderId);
      const slot = existingMapped ?? freeSlots.shift();
      if (!slot) return order;

      cubbyAssignments[order.orderId] = slot.cubbyId;
      const payload = Buffer.from(
        JSON.stringify({
          rackId: rack.rackId,
          cubbyId: slot.cubbyId,
          orderId: order.orderId,
          waveId: detail.wave.waveId,
        }),
        "utf8"
      ).toString("base64url");
      const sealToken = `CPSEAL.${payload}.LOCAL_SIG_${slot.cubbyId}`;
      const idx = rack.cubbies.findIndex((c) => c.cubbyId === slot.cubbyId);
      if (idx >= 0) {
        rack.cubbies[idx] = {
          ...slot,
          status: "ASSIGNED",
          waveId: detail.wave.waveId,
          orderId: order.orderId,
          studentId: order.studentId,
          qrSealToken: sealToken,
          qrUnlockPayload: `campus-pulse://unlock?rackId=${rack.rackId}&cubbyId=${slot.cubbyId}&seal=${encodeURIComponent(sealToken)}`,
          otp: String(430100 + idx),
          assignedAt: nowIso,
        };
      }
      return { ...order, cubbyId: slot.cubbyId };
    });

    detail.orders = updatedOrders;
    state.racksById[rack.rackId] = recomputeRackCapacity(rack);
  }

  const lockEvent: WaveEvent = {
    eventId: `EVT-LOCK-${Date.now().toString(36).toUpperCase()}`,
    waveId: detail.wave.waveId,
    type: "WAVE_LOCKED",
    message: `Wave ${detail.wave.waveId} locked with ${detail.orders.length} orders for Kitchen KOT prep.`,
    payload: { ordersCount: detail.orders.length, cubbyAssignments },
    emittedAt: nowIso,
  };

  const updated: OpsWaveDetail = {
    ...detail,
    wave: {
      ...detail.wave,
      status: "LOCKED",
      ordersCount: detail.orders.length,
      cubbyAssignments,
    },
    metadata: {
      ...detail.metadata,
      updatedAt: nowIso,
      lockedAt: nowIso,
    },
    events: [...detail.events, lockEvent],
    prepStage: "PREPARING",
  };
  state.wavesById.set(updated.wave.waveId, updated);
  return {
    ok: true,
    data: updated,
    connectionStatus: state.connectionStatus,
    fallbackReason: state.fallbackReason,
  };
}

function applyLocalDispatch(
  state: OpsStoreState,
  detail: OpsWaveDetail,
  riderId: string,
  nowIso: string
): OpsWaveDetail {
  const dispatchEvent: WaveEvent = {
    eventId: `EVT-DISP-${Date.now().toString(36).toUpperCase()}`,
    waveId: detail.wave.waveId,
    type: "WAVE_DISPATCHED",
    message: `Wave ${detail.wave.waveId} dispatched via rider ${riderId}.`,
    payload: { riderId, ordersCount: detail.wave.ordersCount },
    emittedAt: nowIso,
  };

  const updated: OpsWaveDetail = {
    ...detail,
    wave: {
      ...detail.wave,
      status: "DISPATCHED",
    },
    metadata: {
      ...detail.metadata,
      updatedAt: nowIso,
      dispatchedAt: nowIso,
      riderId,
    },
    events: [...detail.events, dispatchEvent],
    prepStage: "DISPATCHED",
  };
  state.wavesById.set(updated.wave.waveId, updated);
  return updated;
}

function applyLocalRackDrop(
  state: OpsStoreState,
  detail: OpsWaveDetail,
  riderId: string,
  remoteDropPhotoUrl: string,
  dropProofPreviewUrl: string,
  nowIso: string
): OpsWaveDetail {
  const site = state.sites.find((s) => s.siteId === detail.wave.siteId);
  const rack = site ? state.racksById[site.gateRackId] : undefined;
  const pickupDeadlineAt = toIstIsoString(
    new Date(Date.now() + WAVE_RULES.rackPickupWindowMinutes * 60 * 1000)
  );
  const cubbyAssignments = { ...detail.wave.cubbyAssignments };

  if (rack) {
    const freeSlots = rack.cubbies.filter(
      (c) => c.status === "AVAILABLE" || c.status === "UNLOCKED"
    );

    detail.orders = detail.orders.map((order) => {
      const assignedCubbyId = order.cubbyId ?? cubbyAssignments[order.orderId];
      let targetIdx = assignedCubbyId
        ? rack.cubbies.findIndex((c) => c.cubbyId === assignedCubbyId)
        : rack.cubbies.findIndex((c) => c.orderId === order.orderId);

      if (targetIdx < 0) {
        const nextSlot = freeSlots.shift();
        if (nextSlot) {
          targetIdx = rack.cubbies.findIndex((c) => c.cubbyId === nextSlot.cubbyId);
        }
      }

      if (targetIdx >= 0) {
        const current = rack.cubbies[targetIdx]!;
        cubbyAssignments[order.orderId] = current.cubbyId;
        const payload = Buffer.from(
          JSON.stringify({
            rackId: rack.rackId,
            cubbyId: current.cubbyId,
            orderId: order.orderId,
            waveId: detail.wave.waveId,
          }),
          "utf8"
        ).toString("base64url");
        const sealToken =
          current.qrSealToken ?? `CPSEAL.${payload}.LOCAL_SIG_${current.cubbyId}`;
        rack.cubbies[targetIdx] = {
          ...current,
          status: "DROPPED",
          waveId: detail.wave.waveId,
          orderId: order.orderId,
          studentId: order.studentId,
          qrSealToken: sealToken,
          qrUnlockPayload:
            current.qrUnlockPayload ??
            `campus-pulse://unlock?rackId=${rack.rackId}&cubbyId=${current.cubbyId}&seal=${encodeURIComponent(sealToken)}`,
          otp: current.otp ?? String(440100 + targetIdx),
          riderId,
          dropPhotoUrl: remoteDropPhotoUrl,
          tamperSealVerified: true,
          assignedAt: current.assignedAt ?? nowIso,
          droppedAt: nowIso,
          pickupDeadlineAt,
        };
        return { ...order, cubbyId: current.cubbyId };
      }
      return order;
    });

    state.racksById[rack.rackId] = recomputeRackCapacity(rack);
  }

  const dropEvent: WaveEvent = {
    eventId: `EVT-DROP-${Date.now().toString(36).toUpperCase()}`,
    waveId: detail.wave.waveId,
    type: "RACK_DROPPED",
    message: `Rider ${riderId} dropped ${detail.orders.length} sealed bags into thermal rack. 15-min pickup window active.`,
    payload: {
      riderId,
      cubbyAssignments,
      dropPhotoUrl: remoteDropPhotoUrl,
      pickupDeadlineAt,
    },
    emittedAt: nowIso,
  };

  const updated: OpsWaveDetail = {
    ...detail,
    wave: {
      ...detail.wave,
      status: "RACK_DROPPED",
      cubbyAssignments,
    },
    metadata: {
      ...detail.metadata,
      updatedAt: nowIso,
      riderId,
    },
    events: [...detail.events, dropEvent],
    prepStage: "DROPPED_IN_RACK",
    dropProofPreviewUrl,
    remoteDropPhotoUrl,
    droppedAt: nowIso,
  };

  state.wavesById.set(updated.wave.waveId, updated);
  state.riderEarnings = {
    ...state.riderEarnings,
    completedDropsToday: state.riderEarnings.completedDropsToday + 1,
    activeSessionBonusInr: state.riderEarnings.activeSessionBonusInr + 25,
  };
  return updated;
}

export async function transitionWave(
  waveId: string,
  body: TransitionWaveBody
): Promise<StoreActionResult<OpsWaveDetail>> {
  const state = getState();

  if (state.inFlightWaveIds.has(waveId)) {
    return {
      ok: false,
      statusCode: 409,
      code: "TRANSITION_IN_PROGRESS",
      message: `A transition for wave '${waveId}' is already in flight`,
    };
  }

  state.inFlightWaveIds.add(waveId);
  try {
    let detail = state.wavesById.get(waveId);
    if (!detail && shouldAttemptUpstream(state)) {
      const fetched = await waveClient.getWaveDetail(waveId);
      if (fetched.ok) {
        detail = upsertWaveFromUpstream(state, fetched.data);
      } else if (fetched.kind === "DOMAIN_ERROR") {
        return {
          ok: false,
          statusCode: fetched.statusCode,
          code: fetched.code,
          message: fetched.message,
          details: fetched.details,
        };
      }
    }

    if (!detail) {
      return {
        ok: false,
        statusCode: 404,
        code: "WAVE_NOT_FOUND",
        message: `Wave '${waveId}' was not found`,
      };
    }

    const nowIso = toIstIsoString(new Date());
    const useUpstream = shouldAttemptUpstream(state);

    // -----------------------------------------------------------------------
    // SEED_DEMO_ORDERS (for OPEN waves < 3 orders)
    // -----------------------------------------------------------------------
    if (body.action === "SEED_DEMO_ORDERS") {
      if (detail.wave.status !== "OPEN") {
        return {
          ok: false,
          statusCode: 409,
          code: "WAVE_NOT_OPEN",
          message: `Cannot seed demo orders when wave is '${detail.wave.status}'`,
        };
      }

      if (useUpstream) {
        const liveDetailRes = await waveClient.getWaveDetail(waveId);
        if (liveDetailRes.ok) {
          detail = upsertWaveFromUpstream(state, liveDetailRes.data);
        } else if (liveDetailRes.kind === "DOMAIN_ERROR") {
          return {
            ok: false,
            statusCode: liveDetailRes.statusCode,
            code: liveDetailRes.code,
            message: liveDetailRes.message,
          };
        } else {
          markDegraded(state, liveDetailRes.message);
        }
      }

      const needed = Math.max(1, WAVE_RULES.minBatch - detail.orders.length);
      const demoProfiles = [
        {
          studentId: "STU-103",
          studentName: "Rohan Kulkarni",
          roomNumber: "B-208",
          restaurantId: "REST-EATRIGHT-01",
          itemId: "ITEM-ER-01",
          itemName: "Paneer Tikka Millet Bowl",
          unitPriceInr: 149,
        },
        {
          studentId: "STU-104",
          studentName: "Ananya Verma",
          roomNumber: "B-412",
          restaurantId: "REST-99STORE-01",
          itemId: "ITEM-99-01",
          itemName: "Dal Tadka + 3 Phulka Combo",
          unitPriceInr: 99,
        },
        {
          studentId: "STU-105",
          studentName: "Kabir Singh",
          roomNumber: "B-109",
          restaurantId: "REST-EATRIGHT-01",
          itemId: "ITEM-ER-02",
          itemName: "EatRight Paneer Roll",
          unitPriceInr: 160,
        },
      ];

      const windowDate = detail.metadata.windowDate || toIstDateString(new Date());
      const anchoredTime =
        detail.wave.windowTime === "00:00" ? "23:45" : detail.wave.windowTime;
      const anchoredJoinedAt = `${windowDate}T${anchoredTime}:00.000+05:30`;

      if (useUpstream && state.connectionStatus !== "DEGRADED_FALLBACK") {
        let upstreamDegraded = false;
        for (let i = 0; i < needed; i += 1) {
          const prof = demoProfiles[i % demoProfiles.length]!;
          const joinRes = await waveClient.joinWave({
            siteId: detail.wave.siteId,
            windowTime: detail.wave.windowTime,
            windowDate,
            joinedAt: anchoredJoinedAt,
            studentId: prof.studentId,
            studentName: prof.studentName,
            roomNumber: prof.roomNumber,
            restaurantId: prof.restaurantId,
            items: [
              {
                itemId: prof.itemId,
                name: prof.itemName,
                quantity: 1,
                unitPriceInr: prof.unitPriceInr,
              },
            ],
            instamartItems: [],
            applyMessCreditInr: 0,
          });
          if (!joinRes.ok) {
            if (joinRes.kind === "DOMAIN_ERROR") {
              return {
                ok: false,
                statusCode: joinRes.statusCode,
                code: joinRes.code,
                message: joinRes.message,
                details: joinRes.details,
              };
            }
            markDegraded(state, joinRes.message);
            upstreamDegraded = true;
            break;
          }
        }

        if (!upstreamDegraded) {
          const refreshed = await waveClient.getWaveDetail(waveId);
          if (refreshed.ok) {
            const upserted = upsertWaveFromUpstream(state, refreshed.data);
            state.lastSyncedAt = nowIso;
            return {
              ok: true,
              data: upserted,
              connectionStatus: state.connectionStatus,
              fallbackReason: null,
            };
          }
          markDegraded(state, refreshed.message);
        }
      }

      // Local fallback / standalone seed
      const extraOrders: WaveParticipantOrder[] = [];
      for (let i = 0; i < needed; i += 1) {
        const prof = demoProfiles[i % demoProfiles.length]!;
        extraOrders.push({
          orderId: `ORD-DEMO-${Date.now().toString(36).toUpperCase()}-${i + 1}`,
          waveId: detail.wave.waveId,
          siteId: detail.wave.siteId,
          studentId: prof.studentId,
          studentName: prof.studentName,
          roomNumber: prof.roomNumber,
          restaurantId: prof.restaurantId,
          items: [
            {
              itemId: prof.itemId,
              name: prof.itemName,
              quantity: 1,
              unitPriceInr: prof.unitPriceInr,
            },
          ],
          instamartItems: [],
          pricing: calculateWavePricing({
            foodSubtotalInr: prof.unitPriceInr,
            mode: "WAVE",
          }),
          routing: "WAVE",
          joinedAt: nowIso,
        });
      }

      const mergedOrders = [...detail.orders, ...extraOrders];
      const restaurantIds = Array.from(
        new Set(mergedOrders.map((o) => o.restaurantId))
      );
      const updated: OpsWaveDetail = {
        ...detail,
        orders: mergedOrders,
        wave: {
          ...detail.wave,
          ordersCount: mergedOrders.length,
          restaurantIds,
        },
        metadata: {
          ...detail.metadata,
          updatedAt: nowIso,
        },
      };
      state.wavesById.set(waveId, updated);
      return {
        ok: true,
        data: updated,
        connectionStatus: state.connectionStatus,
        fallbackReason: state.fallbackReason,
      };
    }

    // -----------------------------------------------------------------------
    // LOCK (OPEN -> LOCKED)
    // -----------------------------------------------------------------------
    if (body.action === "LOCK") {
      if (detail.wave.status !== "OPEN") {
        return {
          ok: false,
          statusCode: 409,
          code: "WAVE_NOT_OPEN",
          message: `Only OPEN waves can be locked (current status: '${detail.wave.status}')`,
        };
      }
      if (detail.orders.length < WAVE_RULES.minBatch) {
        return {
          ok: false,
          statusCode: 409,
          code: "INSUFFICIENT_ORDERS",
          message: `Minimum ${WAVE_RULES.minBatch} orders required to lock wave (currently ${detail.orders.length})`,
        };
      }

      if (useUpstream) {
        const evalRes = await waveClient.evaluateWave(waveId);
        if (!evalRes.ok) {
          if (evalRes.kind === "DOMAIN_ERROR") {
            return {
              ok: false,
              statusCode: evalRes.statusCode,
              code: evalRes.code,
              message: evalRes.message,
              details: evalRes.details,
            };
          }
          markDegraded(state, evalRes.message);
          return applyLocalLock(state, detail, nowIso);
        }

        const refreshed = await waveClient.getWaveDetail(waveId);
        const site = state.sites.find((s) => s.siteId === detail!.wave.siteId);
        const rackRes = site ? await waveClient.getRack(site.gateRackId) : null;
        if (rackRes?.ok) {
          state.racksById[rackRes.data.rackId] = rackRes.data;
        }
        if (refreshed.ok) {
          const upserted = upsertWaveFromUpstream(state, refreshed.data);
          state.connectionStatus = "LIVE_WAVE_ENGINE";
          state.fallbackReason = null;
          state.lastSyncedAt = nowIso;
          return {
            ok: true,
            data: upserted,
            connectionStatus: state.connectionStatus,
            fallbackReason: null,
          };
        }
        markDegraded(state, refreshed.message);
      }

      return applyLocalLock(state, detail, nowIso);
    }

    // -----------------------------------------------------------------------
    // DISPATCH (LOCKED -> DISPATCHED)
    // -----------------------------------------------------------------------
    if (body.action === "DISPATCH") {
    if (detail.wave.status !== "LOCKED") {
        return {
          ok: false,
          statusCode: 409,
          code: "WAVE_NOT_LOCKED",
          message: `Only LOCKED waves can be dispatched (current status: '${detail.wave.status}')`,
        };
      }

      if (detail.orders.length > 0 && detail.sealedOrderIds.length < detail.orders.length) {
        return {
          ok: false,
          statusCode: 409,
          code: "POUCHES_NOT_SEALED",
          message: `Seal all eco-pouches (${detail.sealedOrderIds.length}/${detail.orders.length} sealed) before dispatching wave`,
          details: {
            sealedCount: detail.sealedOrderIds.length,
            totalOrders: detail.orders.length,
          },
        };
      }

      const riderId = body.riderId ?? detail.metadata.riderId ?? "RIDER-CAMPUS-01";

      if (useUpstream) {
        const dispatchRes = await waveClient.dispatchWave(waveId, riderId);
        if (!dispatchRes.ok) {
          if (dispatchRes.kind === "DOMAIN_ERROR") {
            return {
              ok: false,
              statusCode: dispatchRes.statusCode,
              code: dispatchRes.code,
              message: dispatchRes.message,
              details: dispatchRes.details,
            };
          }
          markDegraded(state, dispatchRes.message);
          const localUpdated = applyLocalDispatch(state, detail, riderId, nowIso);
          return {
            ok: true,
            data: localUpdated,
            connectionStatus: state.connectionStatus,
            fallbackReason: state.fallbackReason,
          };
        }

        const refreshed = await waveClient.getWaveDetail(waveId);
        if (refreshed.ok) {
          const upserted = upsertWaveFromUpstream(state, refreshed.data);
          state.connectionStatus = "LIVE_WAVE_ENGINE";
          state.fallbackReason = null;
          state.lastSyncedAt = nowIso;
          return {
            ok: true,
            data: upserted,
            connectionStatus: state.connectionStatus,
            fallbackReason: null,
          };
        }
        markDegraded(state, refreshed.message);
        return {
          ok: false,
          statusCode: 502,
          code: "UPSTREAM_SYNC_FAILED",
          message: `Wave dispatched upstream, but refreshing wave state failed: ${refreshed.message}`,
        };
      }

      const localUpdated = applyLocalDispatch(state, detail, riderId, nowIso);
      return {
        ok: true,
        data: localUpdated,
        connectionStatus: state.connectionStatus,
        fallbackReason: state.fallbackReason,
      };
    }

    // -----------------------------------------------------------------------
    // RACK_DROP (DISPATCHED -> RACK_DROPPED)
    // -----------------------------------------------------------------------
    if (body.action === "RACK_DROP") {
      if (detail.wave.status !== "DISPATCHED") {
        return {
          ok: false,
          statusCode: 409,
          code: "WAVE_NOT_DISPATCHED",
          message: `Only DISPATCHED waves can be dropped into the rack (current status: '${detail.wave.status}')`,
        };
      }

      const site = state.sites.find((s) => s.siteId === detail!.wave.siteId);
      const rackId = site?.gateRackId ?? "RACK-B-01";

      // Enforce full pre-drop verification chain: seals, QR scan on the wave's rack, and proof photo.
      if (detail.orders.length > 0 && detail.sealedOrderIds.length < detail.orders.length) {
        return {
          ok: false,
          statusCode: 409,
          code: "POUCHES_NOT_SEALED",
          message: `All eco-pouches must be sealed before rack drop (${detail.sealedOrderIds.length}/${detail.orders.length}).`,
        };
      }
      if (!detail.qrVerifiedRackId || detail.qrVerifiedRackId.toUpperCase() !== rackId.toUpperCase()) {
        return {
          ok: false,
          statusCode: 409,
          code: "RACK_QR_NOT_VERIFIED",
          message: `Scan and verify Gate Rack '${rackId}' QR before completing rack drop.`,
        };
      }
      const hasProof = Boolean(
        body.remoteDropPhotoUrl || body.dropProofPreviewUrl || detail.remoteDropPhotoUrl || detail.dropProofPreviewUrl
      );
      if (!hasProof) {
        return {
          ok: false,
          statusCode: 409,
          code: "DROP_PROOF_REQUIRED",
          message: "Upload a tamper-seal bag proof photo before completing rack drop.",
        };
      }

      const riderId = body.riderId ?? detail.metadata.riderId ?? "RIDER-CAMPUS-01";
      const remoteDropPhotoUrl =
        body.remoteDropPhotoUrl ??
        detail.remoteDropPhotoUrl ??
        getDefaultDropProofUrl();
      const dropProofPreviewUrl =
        body.dropProofPreviewUrl ??
        detail.dropProofPreviewUrl ??
        "/images/seal-proof-4b.jpg";
      const tamperSealVerified =
        detail.orders.length > 0 && detail.sealedOrderIds.length === detail.orders.length;

      if (useUpstream) {
        const assignRes = await waveClient.assignRack(rackId, {
          waveId,
          riderId,
          dropPhotoUrl: remoteDropPhotoUrl,
          tamperSealVerified,
        });

        if (!assignRes.ok) {
          if (assignRes.kind === "DOMAIN_ERROR") {
            return {
              ok: false,
              statusCode: assignRes.statusCode,
              code: assignRes.code,
              message: assignRes.message,
              details: assignRes.details,
            };
          }
          markDegraded(state, assignRes.message);
          const localUpdated = applyLocalRackDrop(
            state,
            detail,
            riderId,
            remoteDropPhotoUrl,
            dropProofPreviewUrl,
            nowIso
          );
          return {
            ok: true,
            data: localUpdated,
            connectionStatus: state.connectionStatus,
            fallbackReason: state.fallbackReason,
          };
        }

        const [refreshedWave, refreshedRack] = await Promise.all([
          waveClient.getWaveDetail(waveId),
          waveClient.getRack(rackId),
        ]);

        if (refreshedRack.ok) {
          state.racksById[refreshedRack.data.rackId] = refreshedRack.data;
        }

        if (refreshedWave.ok) {
          detail.dropProofPreviewUrl = dropProofPreviewUrl;
          detail.remoteDropPhotoUrl = remoteDropPhotoUrl;
          detail.droppedAt = nowIso;
          const upserted = upsertWaveFromUpstream(state, refreshedWave.data);
          state.riderEarnings = {
            ...state.riderEarnings,
            completedDropsToday: state.riderEarnings.completedDropsToday + 1,
            activeSessionBonusInr: state.riderEarnings.activeSessionBonusInr + 25,
          };
          state.connectionStatus = "LIVE_WAVE_ENGINE";
          state.fallbackReason = null;
          state.lastSyncedAt = nowIso;
          return {
            ok: true,
            data: upserted,
            connectionStatus: state.connectionStatus,
            fallbackReason: null,
          };
        }
        markDegraded(state, refreshedWave.message);
        return {
          ok: false,
          statusCode: 502,
          code: "UPSTREAM_SYNC_FAILED",
          message: `Rack drop succeeded upstream, but refreshing wave state failed: ${refreshedWave.message}`,
        };
      }

      const localUpdated = applyLocalRackDrop(
        state,
        detail,
        riderId,
        remoteDropPhotoUrl,
        dropProofPreviewUrl,
        nowIso
      );
      return {
        ok: true,
        data: localUpdated,
        connectionStatus: state.connectionStatus,
        fallbackReason: state.fallbackReason,
      };
    }

    return {
      ok: false,
      statusCode: 400,
      code: "UNSUPPORTED_ACTION",
      message: `Unsupported transition action '${String(body.action)}'`,
    };
  } finally {
    state.inFlightWaveIds.delete(waveId);
  }
}

export function toggleOrderSeals(
  waveId: string,
  body: SealToggleBody
): StoreActionResult<OpsWaveDetail> {
  const state = getState();
  const detail = state.wavesById.get(waveId);
  if (!detail) {
    return {
      ok: false,
      statusCode: 404,
      code: "WAVE_NOT_FOUND",
      message: `Wave '${waveId}' was not found`,
    };
  }

  if (detail.wave.status !== "OPEN" && detail.wave.status !== "LOCKED") {
    return {
      ok: false,
      statusCode: 409,
      code: "SEAL_TOGGLE_LOCKED",
      message: `Cannot modify eco-pouch seals once wave is '${detail.wave.status}'.`,
    };
  }

  const validOrderIds = new Set(detail.orders.map((o) => o.orderId));
  const requestedIds = body.orderIds?.length
    ? body.orderIds
    : body.orderId
      ? [body.orderId]
      : [];

  if (requestedIds.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      code: "MISSING_ORDER_IDS",
      message: "Provide orderId or non-empty orderIds to update eco-pouch seals",
    };
  }

  for (const id of requestedIds) {
    if (!validOrderIds.has(id)) {
      return {
        ok: false,
        statusCode: 404,
        code: "ORDER_NOT_FOUND",
        message: `Order '${id}' does not belong to wave '${waveId}'`,
      };
    }
  }

  const nextSealed = new Set(detail.sealedOrderIds);
  for (const id of requestedIds) {
    if (body.sealed) nextSealed.add(id);
    else nextSealed.delete(id);
  }

  const updated: OpsWaveDetail = {
    ...detail,
    sealedOrderIds: Array.from(nextSealed),
  };
  state.wavesById.set(waveId, updated);

  return {
    ok: true,
    data: updated,
    connectionStatus: state.connectionStatus,
    fallbackReason: state.fallbackReason,
  };
}

export function verifyRiderQr(
  body: VerifyQrBody
): StoreActionResult<{
  verified: true;
  waveId: string;
  rackId: string;
  verifiedAt: string;
  method: "RACK_ID" | "RACK_URI" | "SEAL_TOKEN";
  wave: OpsWaveDetail;
}> {
  const state = getState();
  const detail = state.wavesById.get(body.waveId);
  if (!detail) {
    return {
      ok: false,
      statusCode: 404,
      code: "WAVE_NOT_FOUND",
      message: `Wave '${body.waveId}' was not found`,
    };
  }

  if (detail.wave.status !== "DISPATCHED") {
    return {
      ok: false,
      statusCode: 409,
      code: "WAVE_NOT_DISPATCHED",
      message: `Gate Rack QR verification requires a DISPATCHED wave (current status: '${detail.wave.status}').`,
    };
  }

  const site = state.sites.find((s) => s.siteId === detail.wave.siteId);
  const authoritativeRackId = (site?.gateRackId ?? "").trim().toUpperCase();
  const raw = body.scannedCode.trim();
  const expected = authoritativeRackId || body.expectedRackId.trim().toUpperCase();
  if (authoritativeRackId && body.expectedRackId.trim().toUpperCase() !== authoritativeRackId) {
    return {
      ok: false,
      statusCode: 403,
      code: "RACK_QR_MISMATCH",
      message: `Expected rack '${body.expectedRackId}' does not match wave site's gate rack '${authoritativeRackId}'.`,
    };
  }
  const nowIso = toIstIsoString(new Date());

  let method: "RACK_ID" | "RACK_URI" | "SEAL_TOKEN" | null = null;

  if (/^RACK-[A-Z0-9-]+$/i.test(raw)) {
    if (raw.toUpperCase() !== expected) {
      return {
        ok: false,
        statusCode: 403,
        code: "RACK_QR_MISMATCH",
        message: `Scanned rack '${raw.toUpperCase()}' does not match expected gate rack '${expected}'`,
      };
    }
    method = "RACK_ID";
  } else if (raw.toLowerCase().startsWith("campus-pulse://")) {
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase();
      if (host === "rack") {
        const rackSeg = parsed.pathname.replace(/^\/+/, "").toUpperCase();
        if (!rackSeg) {
          return {
            ok: false,
            statusCode: 400,
            code: "INVALID_QR_CODE",
            message: "Malformed rack QR URI: missing rackId",
          };
        }
        if (rackSeg !== expected) {
          return {
            ok: false,
            statusCode: 403,
            code: "RACK_QR_MISMATCH",
            message: `Scanned rack '${rackSeg}' does not match expected gate rack '${expected}'`,
          };
        }
        method = "RACK_URI";
      } else if (host === "unlock") {
        const rackParam = (parsed.searchParams.get("rackId") ?? "").toUpperCase();
        if (!rackParam) {
          return {
            ok: false,
            statusCode: 400,
            code: "INVALID_QR_CODE",
            message: "Malformed unlock QR URI: missing rackId",
          };
        }
        if (rackParam !== expected) {
          return {
            ok: false,
            statusCode: 403,
            code: "RACK_QR_MISMATCH",
            message: `Scanned rack '${rackParam}' does not match expected gate rack '${expected}'`,
          };
        }
        method = "RACK_URI";
      } else {
        return {
          ok: false,
          statusCode: 400,
          code: "INVALID_QR_CODE",
          message: "Unrecognized campus-pulse:// QR URI host",
        };
      }
    } catch {
      return {
        ok: false,
        statusCode: 400,
        code: "INVALID_QR_CODE",
        message: "Malformed campus-pulse:// QR URI",
      };
    }
  } else if (raw.startsWith("CPSEAL.")) {
    const parts = raw.split(".");
    if (parts.length !== 3 || !parts[1] || !parts[2]) {
      return {
        ok: false,
        statusCode: 400,
        code: "INVALID_SEAL_TOKEN",
        message: "Malformed CPSEAL tamper-seal token",
      };
    }
    try {
      const decoded: unknown = JSON.parse(
        Buffer.from(parts[1], "base64url").toString("utf8")
      );
      if (
        !decoded ||
        typeof decoded !== "object" ||
        Array.isArray(decoded) ||
        typeof (decoded as { rackId?: unknown }).rackId !== "string"
      ) {
        return {
          ok: false,
          statusCode: 400,
          code: "INVALID_SEAL_TOKEN",
          message: "CPSEAL payload missing rackId",
        };
      }
      const tokenRack = (decoded as { rackId: string }).rackId.trim().toUpperCase();
      if (!tokenRack) {
        return {
          ok: false,
          statusCode: 400,
          code: "INVALID_SEAL_TOKEN",
          message: "CPSEAL payload missing rackId",
        };
      }
      if (tokenRack !== expected) {
        return {
          ok: false,
          statusCode: 403,
          code: "RACK_QR_MISMATCH",
          message: `Tamper seal belongs to '${tokenRack}', not '${expected}'`,
        };
      }
      const rack = state.racksById[expected];
      const matchesRackCubby = Boolean(
        rack?.cubbies.some(
          (c) => c.waveId === body.waveId && c.qrSealToken === raw
        )
      );
      if (!matchesRackCubby) {
        return {
          ok: false,
          statusCode: 403,
          code: "TAMPERED_SEAL_TOKEN",
          message: `Seal token does not match any assigned cubby for wave '${body.waveId}'`,
        };
      }
      method = "SEAL_TOKEN";
    } catch {
      return {
        ok: false,
        statusCode: 400,
        code: "INVALID_SEAL_TOKEN",
        message: "Unreadable CPSEAL token payload",
      };
    }
  } else {
    return {
      ok: false,
      statusCode: 400,
      code: "INVALID_QR_CODE",
      message: `Invalid QR code '${raw}'. Scan Gate Thermal Rack QR (e.g., ${expected}) or a valid CPSEAL token.`,
    };
  }

  if (body.pickedOrderIds) {
    const validOrderIds = new Set(detail.orders.map((o) => o.orderId));
    for (const id of body.pickedOrderIds) {
      if (!validOrderIds.has(id)) {
        return {
          ok: false,
          statusCode: 400,
          code: "INVALID_PICKED_ORDER_ID",
          message: `Order '${id}' does not belong to wave '${body.waveId}'.`,
        };
      }
    }
  }

  const updated: OpsWaveDetail = {
    ...detail,
    qrVerifiedRackId: expected,
    qrVerifiedAt: nowIso,
    pickedBagOrderIds: body.pickedOrderIds ?? detail.pickedBagOrderIds,
  };
  state.wavesById.set(body.waveId, updated);

  return {
    ok: true,
    data: {
      verified: true,
      waveId: body.waveId,
      rackId: expected,
      verifiedAt: nowIso,
      method,
      wave: updated,
    },
    connectionStatus: state.connectionStatus,
    fallbackReason: state.fallbackReason,
  };
}

export function attachDropProofToWave(
  waveId: string,
  previewUrl: string,
  remoteDropPhotoUrl: string
): OpsWaveDetail | null {
  const state = getState();
  const detail = state.wavesById.get(waveId);
  if (!detail) return null;
  const updated: OpsWaveDetail = {
    ...detail,
    dropProofPreviewUrl: previewUrl,
    remoteDropPhotoUrl,
  };
  state.wavesById.set(waveId, updated);
  return updated;
}

export function toggleSponsorSlot(
  body: SponsorSlotToggleBody
): StoreActionResult<SponsorCapexSummary> {
  const state = getState();
  const idx = state.sponsorSlots.findIndex((s) => s.slotId === body.slotId);
  if (idx < 0) {
    return {
      ok: false,
      statusCode: 404,
      code: "SPONSOR_SLOT_NOT_FOUND",
      message: `Sponsor slot '${body.slotId}' was not found`,
    };
  }

  const current = state.sponsorSlots[idx]!;
  const nextStatus =
    body.status ?? (current.status === "ACTIVE" ? "AVAILABLE" : "ACTIVE");
  const nextBrand =
    body.brandName ??
    (nextStatus === "AVAILABLE"
      ? "Open 3P Sponsor Slot"
      : current.brandName === "Open 3P Sponsor Slot"
        ? "Red Bull Campus Drop"
        : current.brandName);

  state.sponsorSlots[idx] = {
    ...current,
    status: nextStatus,
    brandName: nextBrand,
    category:
      nextStatus === "AVAILABLE"
        ? "Available Inventory"
        : current.category === "Available Inventory"
          ? "Energy & Night Study"
          : current.category,
  };

  return {
    ok: true,
    data: buildSponsorCapexSummary([...state.sponsorSlots]),
    connectionStatus: state.connectionStatus,
    fallbackReason: state.fallbackReason,
  };
}

export function resetOpsStore(): OpsBootstrapPayload {
  const fresh = buildFreshStoreState();
  globalThis.__campusPulseOpsStore = fresh;
  return buildPayload(fresh, "SITE-HOSTEL-B");
}

export { MESS_SKIP_RULES };
