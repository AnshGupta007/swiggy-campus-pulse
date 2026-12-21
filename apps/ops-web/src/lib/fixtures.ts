import {
  CAMPUS_SITES,
  INSTAMART_NIGHT_DROP_SKUS,
  MESS_SKIP_RULES,
  PRICING_RULES,
  WAVE_PARTNER_RESTAURANTS,
  WAVE_RULES,
  calculateWavePricing,
  generateRackCubbyIds,
  haversineDistanceKm,
  round2,
  toIstDateString,
  toIstIsoString,
  toIstMonthKey,
  type CampusSite,
  type MessSkipLedgerEntry,
  type RackCubbyRecord,
  type WaveEvent,
  type WaveParticipantOrder,
  type WavePartnerRestaurant,
} from "@campus-pulse/contracts";
import type {
  AggregatedPrepItem,
  EatRightWellnessMetrics,
  GateCongestionMetrics,
  HostelMessSkipAggregate,
  MessSkipAdminLedger,
  OpsRackOverview,
  OpsWaveDetail,
  RiderEarningsComparison,
  SponsorCapexSummary,
  SponsorSlot,
} from "./types";

function makeCubbyToken(rackId: string, cubbyId: string, orderId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ rackId, cubbyId, orderId, sealed: true }),
    "utf8"
  ).toString("base64url");
  return `CPSEAL.${payload}.DEMO_SIG_${cubbyId}`;
}

function buildEmptyRack(site: CampusSite): OpsRackOverview {
  const cubbies: RackCubbyRecord[] = generateRackCubbyIds(site.totalCubbies, 4).map(
    (cubbyId) => ({
      rackId: site.gateRackId,
      cubbyId,
      status: "AVAILABLE",
      waveId: null,
      orderId: null,
      studentId: null,
      qrSealToken: null,
      qrUnlockPayload: null,
      otp: null,
      riderId: null,
      dropPhotoUrl: null,
      tamperSealVerified: false,
      assignedAt: null,
      droppedAt: null,
      pickupDeadlineAt: null,
      unlockedAt: null,
    })
  );

  return {
    rackId: site.gateRackId,
    site,
    capacity: {
      total: cubbies.length,
      available: cubbies.length,
      assigned: 0,
      dropped: 0,
      unlocked: 0,
      expired: 0,
    },
    pickupWindowMinutes: WAVE_RULES.rackPickupWindowMinutes,
    cubbies,
  };
}

export function recomputeRackCapacity(rack: OpsRackOverview): OpsRackOverview {
  const counts = {
    total: rack.cubbies.length,
    available: 0,
    assigned: 0,
    dropped: 0,
    unlocked: 0,
    expired: 0,
  };
  for (const c of rack.cubbies) {
    if (c.status === "AVAILABLE") counts.available += 1;
    else if (c.status === "ASSIGNED") counts.assigned += 1;
    else if (c.status === "DROPPED") counts.dropped += 1;
    else if (c.status === "UNLOCKED") counts.unlocked += 1;
    else if (c.status === "EXPIRED") counts.expired += 1;
  }
  return { ...rack, capacity: counts };
}

export function createInitialRacksAndWaves(now = new Date()): {
  waves: OpsWaveDetail[];
  racks: Record<string, OpsRackOverview>;
} {
  const todayIst = toIstDateString(now);
  const nowIso = toIstIsoString(now);

  const racks: Record<string, OpsRackOverview> = {};
  for (const site of CAMPUS_SITES) {
    racks[site.gateRackId] = buildEmptyRack(site);
  }

  const eatRight = WAVE_PARTNER_RESTAURANTS.find((r) => r.restaurantId === "REST-EATRIGHT-01")!;
  const store99 = WAVE_PARTNER_RESTAURANTS.find((r) => r.restaurantId === "REST-99STORE-01")!;
  const pairwiseKm = haversineDistanceKm(eatRight.geo, store99.geo);

  // -------------------------------------------------------------------------
  // 1. Primary Demo Wave: WAVE-HOSTEL-B-2030 (LOCKED / Preparing, 4 orders)
  // -------------------------------------------------------------------------
  const waveBOrders: WaveParticipantOrder[] = [
    {
      orderId: "ORD-B-101",
      waveId: "WAVE-HOSTEL-B-2030",
      siteId: "SITE-HOSTEL-B",
      studentId: "STU-101",
      studentName: "Aarav Mehta",
      roomNumber: "B-314",
      restaurantId: "REST-EATRIGHT-01",
      items: [
        {
          itemId: "ITEM-ER-01",
          name: "Paneer Tikka Millet Bowl",
          quantity: 1,
          unitPriceInr: 149,
        },
      ],
      instamartItems: [
        {
          skuId: "IM-COLDCOFFEE-250",
          name: "Cold Coffee Can",
          quantity: 1,
          unitPriceInr: 59,
        },
        {
          skuId: "IM-ORS-500",
          name: "Electrolyte Hydration Drink",
          quantity: 1,
          unitPriceInr: 49,
        },
      ],
      pricing: calculateWavePricing({
        foodSubtotalInr: 149,
        instamartSubtotalInr: 108,
        mode: "WAVE",
        applyMessCreditInr: 45,
        ordersCount: 1,
      }),
      routing: "WAVE",
      cubbyId: "1A",
      joinedAt: `${todayIst}T20:14:00.000+05:30`,
    },
    {
      orderId: "ORD-B-102",
      waveId: "WAVE-HOSTEL-B-2030",
      siteId: "SITE-HOSTEL-B",
      studentId: "STU-102",
      studentName: "Priya Nair",
      roomNumber: "B-316",
      restaurantId: "REST-99STORE-01",
      items: [
        {
          itemId: "ITEM-99-01",
          name: "Dal Tadka + 3 Phulka Combo",
          quantity: 1,
          unitPriceInr: 99,
        },
      ],
      instamartItems: [],
      pricing: calculateWavePricing({
        foodSubtotalInr: 99,
        instamartSubtotalInr: 0,
        mode: "WAVE",
        ordersCount: 1,
      }),
      routing: "WAVE",
      cubbyId: "1B",
      joinedAt: `${todayIst}T20:16:00.000+05:30`,
    },
    {
      orderId: "ORD-B-103",
      waveId: "WAVE-HOSTEL-B-2030",
      siteId: "SITE-HOSTEL-B",
      studentId: "STU-103",
      studentName: "Rohan Kulkarni",
      roomNumber: "B-208",
      restaurantId: "REST-EATRIGHT-01",
      items: [
        {
          itemId: "ITEM-ER-01",
          name: "Paneer Tikka Millet Bowl",
          quantity: 1,
          unitPriceInr: 149,
        },
        {
          itemId: "ITEM-ER-02",
          name: "EatRight Paneer Roll",
          quantity: 1,
          unitPriceInr: 160,
        },
      ],
      instamartItems: [],
      pricing: calculateWavePricing({
        foodSubtotalInr: 309,
        instamartSubtotalInr: 0,
        mode: "WAVE",
        ordersCount: 1,
      }),
      routing: "WAVE",
      cubbyId: "1C",
      joinedAt: `${todayIst}T20:19:00.000+05:30`,
    },
    {
      orderId: "ORD-B-104",
      waveId: "WAVE-HOSTEL-B-2030",
      siteId: "SITE-HOSTEL-B",
      studentId: "STU-104",
      studentName: "Ananya Verma",
      roomNumber: "B-412",
      restaurantId: "REST-99STORE-01",
      items: [
        {
          itemId: "ITEM-99-01",
          name: "Dal Tadka + 3 Phulka Combo",
          quantity: 1,
          unitPriceInr: 99,
        },
      ],
      instamartItems: [],
      pricing: calculateWavePricing({
        foodSubtotalInr: 99,
        instamartSubtotalInr: 0,
        mode: "WAVE",
        ordersCount: 1,
      }),
      routing: "WAVE",
      cubbyId: "1D",
      joinedAt: `${todayIst}T20:22:00.000+05:30`,
    },
  ];

  const waveBCubbies: Record<string, string> = {
    "ORD-B-101": "1A",
    "ORD-B-102": "1B",
    "ORD-B-103": "1C",
    "ORD-B-104": "1D",
  };

  // Assign cubbies 1A-1D on RACK-B-01
  const rackB = racks["RACK-B-01"]!;
  rackB.cubbies = rackB.cubbies.map((cubby) => {
    const order = waveBOrders.find((o) => o.cubbyId === cubby.cubbyId);
    if (!order) return cubby;
    const sealToken = makeCubbyToken("RACK-B-01", cubby.cubbyId, order.orderId);
    return {
      ...cubby,
      status: "ASSIGNED",
      waveId: "WAVE-HOSTEL-B-2030",
      orderId: order.orderId,
      studentId: order.studentId,
      qrSealToken: sealToken,
      qrUnlockPayload: `campus-pulse://unlock?rackId=RACK-B-01&cubbyId=${cubby.cubbyId}&seal=${encodeURIComponent(sealToken)}`,
      otp: String(420100 + Number(cubby.cubbyId.charCodeAt(1))),
      assignedAt: nowIso,
    };
  });
  racks["RACK-B-01"] = recomputeRackCapacity(rackB);

  const waveBSubtotal = round2(waveBOrders.reduce((s, o) => s + o.pricing.subtotalInr, 0));
  const waveBCluster = {
    restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
    restaurantNames: [eatRight.name, store99.name],
    pairwiseDistanceKm: pairwiseKm,
    coveredOrderCount: waveBOrders.length,
    subtotalInr: waveBSubtotal,
    withinConstraints: true,
  };

  const waveBEvents: WaveEvent[] = [
    {
      eventId: "EVT-B-001",
      waveId: "WAVE-HOSTEL-B-2030",
      type: "WAVE_LOCKED",
      message: `Wave WAVE-HOSTEL-B-2030 locked with 4 orders across 2 adjacent kitchens (${pairwiseKm} km apart).`,
      payload: { ordersCount: 4, pairwiseDistanceKm: pairwiseKm },
      emittedAt: nowIso,
    },
    {
      eventId: "EVT-B-002",
      waveId: "WAVE-HOSTEL-B-2030",
      type: "CUBBIES_RESERVED",
      message: "Reserved 4 unique QR cubbies (1A–1D) on rack RACK-B-01.",
      payload: { rackId: "RACK-B-01", cubbyAssignments: waveBCubbies },
      emittedAt: nowIso,
    },
  ];

  // -------------------------------------------------------------------------
  // 2. Open Wave on Block B (for Lock Gate E2E testing): WAVE-HOSTEL-B-2230
  // -------------------------------------------------------------------------
  const waveBOpenOrders: WaveParticipantOrder[] = [
    {
      orderId: "ORD-B-201",
      waveId: "WAVE-HOSTEL-B-2230",
      siteId: "SITE-HOSTEL-B",
      studentId: "STU-105",
      studentName: "Kabir Singh",
      roomNumber: "B-109",
      restaurantId: "REST-99STORE-01",
      items: [
        {
          itemId: "ITEM-99-01",
          name: "Dal Tadka + 3 Phulka Combo",
          quantity: 1,
          unitPriceInr: 99,
        },
      ],
      instamartItems: [],
      pricing: calculateWavePricing({ foodSubtotalInr: 99, mode: "WAVE" }),
      routing: "WAVE",
      joinedAt: nowIso,
    },
    {
      orderId: "ORD-B-202",
      waveId: "WAVE-HOSTEL-B-2230",
      siteId: "SITE-HOSTEL-B",
      studentId: "STU-106",
      studentName: "Meera Joshi",
      roomNumber: "B-211",
      restaurantId: "REST-EATRIGHT-01",
      items: [
        {
          itemId: "ITEM-ER-02",
          name: "EatRight Paneer Roll",
          quantity: 1,
          unitPriceInr: 160,
        },
      ],
      instamartItems: [],
      pricing: calculateWavePricing({ foodSubtotalInr: 160, mode: "WAVE" }),
      routing: "WAVE",
      joinedAt: nowIso,
    },
    {
      orderId: "ORD-B-203",
      waveId: "WAVE-HOSTEL-B-2230",
      siteId: "SITE-HOSTEL-B",
      studentId: "STU-107",
      studentName: "Devansh Rao",
      roomNumber: "B-502",
      restaurantId: "REST-99STORE-01",
      items: [
        {
          itemId: "ITEM-99-01",
          name: "Dal Tadka + 3 Phulka Combo",
          quantity: 1,
          unitPriceInr: 99,
        },
      ],
      instamartItems: [
        {
          skuId: "IM-MAGGI-4PK",
          name: "Masala Instant Noodles (4-Pack)",
          quantity: 2,
          unitPriceInr: 56,
        },
      ],
      pricing: calculateWavePricing({
        foodSubtotalInr: 99,
        instamartSubtotalInr: 112,
        mode: "WAVE",
      }),
      routing: "WAVE",
      joinedAt: nowIso,
    },
  ];

  // -------------------------------------------------------------------------
  // 3. 5-Order Wave on Block A: WAVE-HOSTEL-A-2030 (LOCKED / Preparing)
  // -------------------------------------------------------------------------
  const waveACubbiesList = ["1A", "1B", "1C", "1D", "2A"] as const;
  const waveAStudents = [
    { id: "STU-201", name: "Ishaan Kapoor", room: "A-104", rest: "REST-EATRIGHT-01", item: "ITEM-ER-01", itemName: "Paneer Tikka Millet Bowl", price: 149 },
    { id: "STU-202", name: "Neha Sharma", room: "A-208", rest: "REST-99STORE-01", item: "ITEM-99-01", itemName: "Dal Tadka + 3 Phulka Combo", price: 99 },
    { id: "STU-203", name: "Siddharth Iyer", room: "A-310", rest: "REST-EATRIGHT-01", item: "ITEM-ER-02", itemName: "EatRight Paneer Roll", price: 160 },
    { id: "STU-204", name: "Tanya Das", room: "A-402", rest: "REST-99STORE-01", item: "ITEM-99-01", itemName: "Dal Tadka + 3 Phulka Combo", price: 99 },
    { id: "STU-205", name: "Vikram Malhotra", room: "A-118", rest: "REST-EATRIGHT-01", item: "ITEM-ER-01", itemName: "Paneer Tikka Millet Bowl", price: 149 },
  ];

  const waveAOrders: WaveParticipantOrder[] = waveAStudents.map((s, idx) => ({
    orderId: `ORD-A-${101 + idx}`,
    waveId: "WAVE-HOSTEL-A-2030",
    siteId: "SITE-HOSTEL-A",
    studentId: s.id,
    studentName: s.name,
    roomNumber: s.room,
    restaurantId: s.rest,
    items: [{ itemId: s.item, name: s.itemName, quantity: 1, unitPriceInr: s.price }],
    instamartItems: [],
    pricing: calculateWavePricing({ foodSubtotalInr: s.price, mode: "WAVE" }),
    routing: "WAVE",
    cubbyId: waveACubbiesList[idx],
    joinedAt: nowIso,
  }));

  const waveACubbies: Record<string, string> = {};
  for (const order of waveAOrders) {
    if (order.cubbyId) waveACubbies[order.orderId] = order.cubbyId;
  }

  const rackA = racks["RACK-A-01"]!;
  rackA.cubbies = rackA.cubbies.map((cubby) => {
    const order = waveAOrders.find((o) => o.cubbyId === cubby.cubbyId);
    if (!order) return cubby;
    const sealToken = makeCubbyToken("RACK-A-01", cubby.cubbyId, order.orderId);
    return {
      ...cubby,
      status: "ASSIGNED",
      waveId: "WAVE-HOSTEL-A-2030",
      orderId: order.orderId,
      studentId: order.studentId,
      qrSealToken: sealToken,
      qrUnlockPayload: `campus-pulse://unlock?rackId=RACK-A-01&cubbyId=${cubby.cubbyId}&seal=${encodeURIComponent(sealToken)}`,
      otp: String(510100 + Number(cubby.cubbyId.charCodeAt(0))),
      assignedAt: nowIso,
    };
  });
  racks["RACK-A-01"] = recomputeRackCapacity(rackA);

  const waveACluster = {
    restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
    restaurantNames: [eatRight.name, store99.name],
    pairwiseDistanceKm: pairwiseKm,
    coveredOrderCount: waveAOrders.length,
    subtotalInr: round2(waveAOrders.reduce((s, o) => s + o.pricing.subtotalInr, 0)),
    withinConstraints: true,
  };

  // -------------------------------------------------------------------------
  // 4. Empty / Zero-Order Wave Scenario: WAVE-PG-NORTH-0000
  // -------------------------------------------------------------------------
  const waves: OpsWaveDetail[] = [
    {
      wave: {
        waveId: "WAVE-HOSTEL-B-2030",
        siteId: "SITE-HOSTEL-B",
        windowTime: "20:30",
        status: "LOCKED",
        ordersCount: waveBOrders.length,
        minBatch: WAVE_RULES.minBatch,
        targetBatch: WAVE_RULES.targetBatch,
        restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
        cubbyAssignments: waveBCubbies,
      },
      metadata: {
        windowDate: todayIst,
        closeTimeIso: `${todayIst}T20:30:00.000+05:30`,
        createdAt: `${todayIst}T20:10:00.000+05:30`,
        updatedAt: nowIso,
        lockedAt: nowIso,
        dispatchedAt: null,
        riderId: null,
        fallbackReason: null,
        clusterDistanceKm: pairwiseKm,
      },
      orders: waveBOrders,
      events: waveBEvents,
      clusterAnalysis: {
        winningCluster: waveBCluster,
        candidateClusters: [waveBCluster],
      },
      prepStage: "PREPARING",
      sealedOrderIds: [],
      pickedBagOrderIds: [],
      qrVerifiedRackId: null,
      qrVerifiedAt: null,
      dropProofPreviewUrl: null,
      remoteDropPhotoUrl: null,
      droppedAt: null,
    },
    {
      wave: {
        waveId: "WAVE-HOSTEL-B-2230",
        siteId: "SITE-HOSTEL-B",
        windowTime: "22:30",
        status: "OPEN",
        ordersCount: waveBOpenOrders.length,
        minBatch: WAVE_RULES.minBatch,
        targetBatch: WAVE_RULES.targetBatch,
        restaurantIds: ["REST-99STORE-01", "REST-EATRIGHT-01"],
        cubbyAssignments: {},
      },
      metadata: {
        windowDate: todayIst,
        closeTimeIso: `${todayIst}T22:30:00.000+05:30`,
        createdAt: nowIso,
        updatedAt: nowIso,
        lockedAt: null,
        dispatchedAt: null,
        riderId: null,
        fallbackReason: null,
        clusterDistanceKm: pairwiseKm,
      },
      orders: waveBOpenOrders,
      events: [],
      clusterAnalysis: {
        winningCluster: {
          restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
          restaurantNames: [eatRight.name, store99.name],
          pairwiseDistanceKm: pairwiseKm,
          coveredOrderCount: waveBOpenOrders.length,
          subtotalInr: round2(waveBOpenOrders.reduce((s, o) => s + o.pricing.subtotalInr, 0)),
          withinConstraints: true,
        },
        candidateClusters: [],
      },
      prepStage: "PREPARING",
      sealedOrderIds: [],
      pickedBagOrderIds: [],
      qrVerifiedRackId: null,
      qrVerifiedAt: null,
      dropProofPreviewUrl: null,
      remoteDropPhotoUrl: null,
      droppedAt: null,
    },
    {
      wave: {
        waveId: "WAVE-HOSTEL-A-2030",
        siteId: "SITE-HOSTEL-A",
        windowTime: "20:30",
        status: "LOCKED",
        ordersCount: waveAOrders.length,
        minBatch: WAVE_RULES.minBatch,
        targetBatch: WAVE_RULES.targetBatch,
        restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
        cubbyAssignments: waveACubbies,
      },
      metadata: {
        windowDate: todayIst,
        closeTimeIso: `${todayIst}T20:30:00.000+05:30`,
        createdAt: `${todayIst}T20:10:00.000+05:30`,
        updatedAt: nowIso,
        lockedAt: nowIso,
        dispatchedAt: null,
        riderId: null,
        fallbackReason: null,
        clusterDistanceKm: pairwiseKm,
      },
      orders: waveAOrders,
      events: [],
      clusterAnalysis: {
        winningCluster: waveACluster,
        candidateClusters: [waveACluster],
      },
      prepStage: "PREPARING",
      sealedOrderIds: [],
      pickedBagOrderIds: [],
      qrVerifiedRackId: null,
      qrVerifiedAt: null,
      dropProofPreviewUrl: null,
      remoteDropPhotoUrl: null,
      droppedAt: null,
    },
    {
      wave: {
        waveId: "WAVE-PG-NORTH-0000",
        siteId: "SITE-PG-NORTH",
        windowTime: "00:00",
        status: "OPEN",
        ordersCount: 0,
        minBatch: WAVE_RULES.minBatch,
        targetBatch: WAVE_RULES.targetBatch,
        restaurantIds: [],
        cubbyAssignments: {},
      },
      metadata: {
        windowDate: todayIst,
        closeTimeIso: `${todayIst}T23:59:00.000+05:30`,
        createdAt: nowIso,
        updatedAt: nowIso,
        lockedAt: null,
        dispatchedAt: null,
        riderId: null,
        fallbackReason: null,
        clusterDistanceKm: null,
      },
      orders: [],
      events: [],
      clusterAnalysis: {
        winningCluster: null,
        candidateClusters: [],
      },
      prepStage: "PREPARING",
      sealedOrderIds: [],
      pickedBagOrderIds: [],
      qrVerifiedRackId: null,
      qrVerifiedAt: null,
      dropProofPreviewUrl: null,
      remoteDropPhotoUrl: null,
      droppedAt: null,
    },
  ];

  return { waves, racks };
}

export function createInitialRiderEarnings(): RiderEarningsComparison {
  return {
    corridorMaxDistanceKm: WAVE_RULES.maxKitchenDistanceKm,
    targetBatchBags: WAVE_RULES.targetBatch,
    campusPulse: {
      label: "Campus Pulse Wave Batch",
      netHourlyInr: 102.9,
      upliftPercent: 37.1,
      waitMinutesPerOrder: 1.1,
      waitReductionPercent: 90,
      corridorLabel: "<2 km single corridor",
      batchLabel: "4.5-bag batch drop",
    },
    soloBaseline: {
      label: "Solo On-Demand Baseline",
      netHourlyInr: 75.0,
      waitMinutesPerOrder: 11.0,
      corridorLabel: "Scattered multi-gate runs",
      batchLabel: "1.0-bag solo drop",
    },
    completedDropsToday: 6,
    activeSessionBonusInr: 145,
  };
}

export function createGateCongestionMetrics(
  racks: Record<string, OpsRackOverview>
): GateCongestionMetrics {
  const sites = [
    {
      siteId: "SITE-HOSTEL-B",
      siteName: "Block B Main Gate",
      gateRackId: "RACK-B-01",
      soloBikesPerWindow: 18,
      waveBikesPerWindow: 4,
    },
    {
      siteId: "SITE-HOSTEL-A",
      siteName: "Block A North Hostel",
      gateRackId: "RACK-A-01",
      soloBikesPerWindow: 16,
      waveBikesPerWindow: 3,
    },
    {
      siteId: "SITE-PG-NORTH",
      siteName: "North Campus PG Hub",
      gateRackId: "RACK-PG-01",
      soloBikesPerWindow: 11,
      waveBikesPerWindow: 3,
    },
  ].map((entry) => {
    const rack = racks[entry.gateRackId];
    const occupied = rack
      ? rack.capacity.assigned + rack.capacity.dropped
      : 0;
    const total = rack ? rack.capacity.total : 24;
    const reduction = Math.round(
      ((entry.soloBikesPerWindow - entry.waveBikesPerWindow) /
        entry.soloBikesPerWindow) *
        100
    );
    return {
      ...entry,
      bikeReductionPercent: reduction,
      cubbyOccupiedCount: occupied,
      cubbyTotalCount: total,
      activeWindows: WAVE_RULES.waveWindows.length,
    };
  });

  const soloBikesDaily = sites.reduce(
    (s, x) => s + x.soloBikesPerWindow * x.activeWindows,
    0
  );
  const waveBikesDaily = sites.reduce(
    (s, x) => s + x.waveBikesPerWindow * x.activeWindows,
    0
  );
  const bikesSavedDaily = soloBikesDaily - waveBikesDaily;
  const headlineBikeReductionPercent = Math.round(
    (bikesSavedDaily / Math.max(1, soloBikesDaily)) * 100
  );

  return {
    headlineBikeReductionPercent,
    soloBikesDaily,
    waveBikesDaily,
    bikesSavedDaily,
    avgGateDwellMinutes: 1.8,
    sites,
  };
}

export function createEatRightWellnessMetrics(
  waves: OpsWaveDetail[]
): EatRightWellnessMetrics {
  const allOrders = waves.flatMap((w) => w.orders);
  let eatRightOrdersCount = 0;
  let store99OrdersCount = 0;
  let totalScore = 0;
  let totalProtein = 0;
  let scoredItems = 0;

  for (const order of allOrders) {
    if (order.restaurantId === "REST-EATRIGHT-01") eatRightOrdersCount += 1;
    if (order.restaurantId === "REST-99STORE-01") store99OrdersCount += 1;

    const rest = WAVE_PARTNER_RESTAURANTS.find(
      (r) => r.restaurantId === order.restaurantId
    );
    for (const item of order.items) {
      const menuItem = rest?.menu.find((m) => m.itemId === item.itemId);
      if (menuItem) {
        totalScore += menuItem.eatRightScore * item.quantity;
        totalProtein += menuItem.proteinG * item.quantity;
        scoredItems += item.quantity;
      }
    }
  }

  const avgEatRightScore =
    scoredItems > 0 ? round2(totalScore / scoredItems) : 88.4;
  const avgProteinGramsPerOrder =
    allOrders.length > 0 ? round2(totalProtein / allOrders.length) : 22.8;
  const healthyAnd99Count = eatRightOrdersCount + store99OrdersCount;
  const healthyAnd99AdoptionPercent =
    allOrders.length > 0
      ? round2((healthyAnd99Count / allOrders.length) * 100)
      : 100;

  return {
    avgEatRightScore,
    avgProteinGramsPerOrder,
    healthyAnd99AdoptionPercent,
    dineCashEarnedPerOrderInr: PRICING_RULES.dineCashEarnedPerOrderInr,
    totalDineCashVelocityInr:
      (allOrders.length + 184) * PRICING_RULES.dineCashEarnedPerOrderInr,
    eatRightOrdersCount,
    store99OrdersCount,
  };
}

export function createInitialMessSkipLedger(
  now = new Date(),
  liveEntries: MessSkipLedgerEntry[] = []
): MessSkipAdminLedger {
  const todayIst = toIstDateString(now);
  const monthKey = toIstMonthKey(now);
  const expiresAt = toIstIsoString(
    new Date(now.getTime() + MESS_SKIP_RULES.creditExpiryDays * 24 * 60 * 60 * 1000)
  );

  const hostels: HostelMessSkipAggregate[] = [
    {
      hostelId: "SITE-HOSTEL-B",
      hostelName: "Block B Main Gate",
      eligible: true,
      dailySkipHeadcount: 142,
      monthlySkipHeadcount: 1840,
      contractorProfitDailyInr: 142 * MESS_SKIP_RULES.contractorGainInr,
      messFundDailyInr: 142 * MESS_SKIP_RULES.messFundContributionInr,
      studentCreditDailyInr: 142 * MESS_SKIP_RULES.studentCreditInr,
      mealBreakdown: { BREAKFAST: 28, LUNCH: 36, SNACKS: 18, DINNER: 60 },
    },
    {
      hostelId: "SITE-HOSTEL-A",
      hostelName: "Block A North Hostel",
      eligible: true,
      dailySkipHeadcount: 118,
      monthlySkipHeadcount: 1525,
      contractorProfitDailyInr: 118 * MESS_SKIP_RULES.contractorGainInr,
      messFundDailyInr: 118 * MESS_SKIP_RULES.messFundContributionInr,
      studentCreditDailyInr: 118 * MESS_SKIP_RULES.studentCreditInr,
      mealBreakdown: { BREAKFAST: 22, LUNCH: 31, SNACKS: 14, DINNER: 51 },
    },
    {
      hostelId: "SITE-PG-NORTH",
      hostelName: "North Campus PG Hub (Ineligible PG)",
      eligible: false,
      dailySkipHeadcount: 0,
      monthlySkipHeadcount: 0,
      contractorProfitDailyInr: 0,
      messFundDailyInr: 0,
      studentCreditDailyInr: 0,
      mealBreakdown: { BREAKFAST: 0, LUNCH: 0, SNACKS: 0, DINNER: 0 },
    },
  ];

  const fallbackEntries: MessSkipLedgerEntry[] = [
    {
      creditId: "MSC-DEMO-101",
      studentId: "STU-101",
      hostelId: "SITE-HOSTEL-B",
      mealSlot: "DINNER",
      mealDate: todayIst,
      mealStartsAt: `${todayIst}T20:00:00.000+05:30`,
      monthKey,
      skippedAt: `${todayIst}T15:30:00.000+05:30`,
      messSavedInr: MESS_SKIP_RULES.messSavedInr,
      contractorGainInr: MESS_SKIP_RULES.contractorGainInr,
      messFundContributionInr: MESS_SKIP_RULES.messFundContributionInr,
      brandCoFundInr: MESS_SKIP_RULES.brandCoFundInr,
      studentCreditInr: MESS_SKIP_RULES.studentCreditInr,
      expiresAt,
      redeemedAt: null,
      status: "CREDITED",
      effectiveStatus: "CREDITED",
    },
    {
      creditId: "MSC-DEMO-102",
      studentId: "STU-102",
      hostelId: "SITE-HOSTEL-B",
      mealSlot: "LUNCH",
      mealDate: todayIst,
      mealStartsAt: `${todayIst}T12:30:00.000+05:30`,
      monthKey,
      skippedAt: `${todayIst}T09:15:00.000+05:30`,
      messSavedInr: MESS_SKIP_RULES.messSavedInr,
      contractorGainInr: MESS_SKIP_RULES.contractorGainInr,
      messFundContributionInr: MESS_SKIP_RULES.messFundContributionInr,
      brandCoFundInr: MESS_SKIP_RULES.brandCoFundInr,
      studentCreditInr: MESS_SKIP_RULES.studentCreditInr,
      expiresAt,
      redeemedAt: `${todayIst}T13:02:00.000+05:30`,
      status: "REDEEMED",
      effectiveStatus: "REDEEMED",
    },
    {
      creditId: "MSC-DEMO-201",
      studentId: "STU-201",
      hostelId: "SITE-HOSTEL-A",
      mealSlot: "DINNER",
      mealDate: todayIst,
      mealStartsAt: `${todayIst}T20:00:00.000+05:30`,
      monthKey,
      skippedAt: `${todayIst}T16:10:00.000+05:30`,
      messSavedInr: MESS_SKIP_RULES.messSavedInr,
      contractorGainInr: MESS_SKIP_RULES.contractorGainInr,
      messFundContributionInr: MESS_SKIP_RULES.messFundContributionInr,
      brandCoFundInr: MESS_SKIP_RULES.brandCoFundInr,
      studentCreditInr: MESS_SKIP_RULES.studentCreditInr,
      expiresAt,
      redeemedAt: null,
      status: "CREDITED",
      effectiveStatus: "CREDITED",
    },
  ];

  const mergedEntries =
    liveEntries.length > 0
      ? [
          ...liveEntries,
          ...fallbackEntries.filter(
            (f) => !liveEntries.some((l) => l.creditId === f.creditId)
          ),
        ]
      : fallbackEntries;

  const dailyTotalHeadcount = hostels.reduce(
    (s, h) => s + h.dailySkipHeadcount,
    0
  );

  return {
    rules: {
      messSavedInr: MESS_SKIP_RULES.messSavedInr,
      contractorGainInr: MESS_SKIP_RULES.contractorGainInr,
      messFundContributionInr: MESS_SKIP_RULES.messFundContributionInr,
      brandCoFundInr: MESS_SKIP_RULES.brandCoFundInr,
      studentCreditInr: MESS_SKIP_RULES.studentCreditInr,
      cutoffHoursBeforeMeal: MESS_SKIP_RULES.cutoffHoursBeforeMeal,
      maxSkipsPerMonth: MESS_SKIP_RULES.maxSkipsPerMonth,
      creditExpiryDays: MESS_SKIP_RULES.creditExpiryDays,
    },
    dailyTotalHeadcount,
    totalContractorProfitDailyInr:
      dailyTotalHeadcount * MESS_SKIP_RULES.contractorGainInr,
    totalMessRawSavedDailyInr:
      dailyTotalHeadcount * MESS_SKIP_RULES.messSavedInr,
    totalMessFundDailyInr:
      dailyTotalHeadcount * MESS_SKIP_RULES.messFundContributionInr,
    totalStudentCreditDailyInr:
      dailyTotalHeadcount * MESS_SKIP_RULES.studentCreditInr,
    hostels,
    recentEntries: mergedEntries,
  };
}

export function createInitialSponsorSlots(): SponsorSlot[] {
  return [
    {
      slotId: "WRAP-B-EXT",
      rackId: "RACK-B-01",
      siteId: "SITE-HOSTEL-B",
      siteName: "Block B Main Gate",
      placement: "Full Thermal Rack Exterior Wrap (24-Cubby Panel)",
      brandName: "Boat Campus Audio",
      category: "Consumer Electronics",
      monthlyFeeInr: 18500,
      dailyImpressions: 4200,
      status: "ACTIVE",
      capexTargetInr: 50000,
      termMonths: 3,
    },
    {
      slotId: "WRAP-B-TOP",
      rackId: "RACK-B-01",
      siteId: "SITE-HOSTEL-B",
      siteName: "Block B Main Gate",
      placement: "Header Lightbox + Cubby Door Decals (1A–6D)",
      brandName: "MuscleBlaze Fuel",
      category: "High-Protein Nutrition",
      monthlyFeeInr: 14500,
      dailyImpressions: 3800,
      status: "ACTIVE",
      capexTargetInr: 50000,
      termMonths: 3,
    },
    {
      slotId: "WRAP-A-EXT",
      rackId: "RACK-A-01",
      siteId: "SITE-HOSTEL-A",
      siteName: "Block A North Hostel",
      placement: "Full Thermal Rack Exterior Wrap (24-Cubby Panel)",
      brandName: "Nescafe Cold Brew",
      category: "Beverages & Night Study",
      monthlyFeeInr: 17000,
      dailyImpressions: 3650,
      status: "ACTIVE",
      capexTargetInr: 50000,
      termMonths: 3,
    },
    {
      slotId: "WRAP-PG-EXT",
      rackId: "RACK-PG-01",
      siteId: "SITE-PG-NORTH",
      siteName: "North Campus PG Hub",
      placement: "Side Panel + QR Scan Halo Wrap",
      brandName: "Open 3P Sponsor Slot",
      category: "Available Inventory",
      monthlyFeeInr: 15000,
      dailyImpressions: 2900,
      status: "AVAILABLE",
      capexTargetInr: 50000,
      termMonths: 3,
    },
  ];
}

export function buildSponsorCapexSummary(slots: SponsorSlot[]): SponsorCapexSummary {
  const rackCapexTargetInr = 50000;
  const activeSlots = slots.filter((s) => s.status === "ACTIVE");
  const totalMonthlyCommitmentsInr = activeSlots.reduce(
    (s, slot) => s + slot.monthlyFeeInr,
    0
  );
  const annualizedCommitmentsInr = totalMonthlyCommitmentsInr * 12;
  const capexRecoveryPercent = round2(
    Math.min(100, (totalMonthlyCommitmentsInr / rackCapexTargetInr) * 100)
  );

  return {
    rackCapexTargetInr,
    totalMonthlyCommitmentsInr,
    annualizedCommitmentsInr,
    capexRecoveryPercent,
    activeSlotCount: activeSlots.length,
    totalSlotCount: slots.length,
    slots,
  };
}

export function aggregateWavePrepItems(
  orders: WaveParticipantOrder[],
  restaurants: WavePartnerRestaurant[]
): AggregatedPrepItem[] {
  const map = new Map<string, AggregatedPrepItem>();

  for (const order of orders) {
    const rest = restaurants.find((r) => r.restaurantId === order.restaurantId);
    const restaurantName = rest?.name ?? order.restaurantId;

    for (const item of order.items) {
      const menuItem = rest?.menu.find((m) => m.itemId === item.itemId);
      const key = `FOOD:${order.restaurantId}:${item.itemId}`;
      const existing = map.get(key);
      if (existing) {
        existing.totalQuantity += item.quantity;
      } else {
        map.set(key, {
          key,
          itemId: item.itemId,
          name: item.name,
          restaurantId: order.restaurantId,
          restaurantName,
          totalQuantity: item.quantity,
          isVeg: menuItem?.isVeg ?? true,
          prepTimeMinutes: menuItem?.prepTimeMinutes ?? rest?.avgPrepMinutes ?? 14,
          kind: "FOOD",
        });
      }
    }

    for (const im of order.instamartItems) {
      const key = `INSTAMART:${im.skuId}`;
      const existing = map.get(key);
      if (existing) {
        existing.totalQuantity += im.quantity;
      } else {
        map.set(key, {
          key,
          itemId: im.skuId,
          name: `${im.name} (Instamart)`,
          restaurantId: "INSTAMART-DARKSTORE",
          restaurantName: "Instamart Night Drop",
          totalQuantity: im.quantity,
          isVeg: true,
          prepTimeMinutes: 3,
          kind: "INSTAMART",
        });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.totalQuantity - a.totalQuantity);
}

export { CAMPUS_SITES, INSTAMART_NIGHT_DROP_SKUS, WAVE_PARTNER_RESTAURANTS };
