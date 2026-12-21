import {
  PRICING_RULES,
  type ArenaLeaderboardRow,
  type CampusSite,
  type CatalogFoodItem,
  type CopilotMessage,
  type DineCashBalance,
  type DineCashOffer,
  type InstamartNightDropItem,
  type MealSlot,
  type MessSkipCredit,
  type RackCubby,
  type SquadSplitSession,
  type WaveOrder,
} from "./contracts";
import { allocateSquadSharesPaise, calculateWaveCartPricing } from "./pricing";

export const DEMO_STUDENT = {
  studentId: "STU-101",
  name: "Aarav Mehta",
  hostelId: "SITE-HOSTEL-B",
  roomNumber: "B-314",
  floorLabel: "3rd Floor East",
  waveStreak: 9,
  eatRightScore: 88,
  dineCashBalanceInr: 70,
  ordersCompleted: 7,
} as const;

export const INITIAL_DINECASH_BALANCE: DineCashBalance = {
  studentId: DEMO_STUDENT.studentId,
  name: DEMO_STUDENT.name,
  hostelId: DEMO_STUDENT.hostelId,
  balanceInr: DEMO_STUDENT.dineCashBalanceInr,
  ordersCompleted: DEMO_STUDENT.ordersCompleted,
};

export const CAMPUS_SITES: CampusSite[] = [
  {
    siteId: "SITE-HOSTEL-B",
    name: "Block B Main Gate",
    type: "HOSTEL",
    gateRackId: "RACK-B1",
    totalCubbies: 24,
    activeWaveWindows: ["13:00", "17:30", "20:30", "22:30", "23:30"],
  },
  {
    siteId: "SITE-HOSTEL-A",
    name: "Block A Girls Hostel",
    type: "HOSTEL",
    gateRackId: "RACK-A1",
    totalCubbies: 18,
    activeWaveWindows: ["13:00", "17:30", "20:30", "22:30", "23:30"],
  },
  {
    siteId: "SITE-HOSTEL-C",
    name: "Block C Engineering Hostel",
    type: "HOSTEL",
    gateRackId: "RACK-C1",
    totalCubbies: 24,
    activeWaveWindows: ["13:00", "17:30", "20:30", "22:30", "23:30"],
  },
  {
    siteId: "SITE-PG-NORTH",
    name: "North Campus PG Hub",
    type: "PG_HUB",
    gateRackId: "RACK-N1",
    totalCubbies: 20,
    activeWaveWindows: ["13:00", "17:30", "20:30", "22:30", "00:00"],
  },
  {
    siteId: "SITE-PG-SOUTH",
    name: "South Gate Scholar PG",
    type: "PG_HUB",
    gateRackId: "RACK-S1",
    totalCubbies: 16,
    activeWaveWindows: ["13:00", "17:30", "20:30", "22:30", "00:00"],
  },
];

export const WAVE_DISPLAY_META: Record<
  string,
  {
    label: string;
    windowLabel: string;
    etaLabel: string;
    initialSecondsLeft: number;
    pickupHoldSecondsLeft: number;
    userCubbyId: string;
    rackId: string;
    riderName: string;
    riderPhoneHint: string;
  }
> = {
  "WAVE-HOSTEL-B-2330": {
    label: "11:30 PM Block B Wave",
    windowLabel: "11:30 PM",
    etaLabel: "Est. gate drop 11:34 PM",
    initialSecondsLeft: 8 * 60,
    pickupHoldSecondsLeft: 14 * 60 + 20,
    userCubbyId: "4B",
    rackId: "RACK-B1",
    riderName: "Karthik R.",
    riderPhoneHint: "Verified wave captain · EV bike",
  },
  "WAVE-HOSTEL-B-1300": {
    label: "1:00 PM Block B Wave",
    windowLabel: "1:00 PM",
    etaLabel: "Dropped inside Rack B1",
    initialSecondsLeft: 0,
    pickupHoldSecondsLeft: 11 * 60 + 45,
    userCubbyId: "4B",
    rackId: "RACK-B1",
    riderName: "Sandeep V.",
    riderPhoneHint: "Verified wave captain · EV scooter",
  },
  "WAVE-HOSTEL-B-2030": {
    label: "8:30 PM Block B Wave",
    windowLabel: "8:30 PM",
    etaLabel: "Kitchen packing in progress",
    initialSecondsLeft: 4 * 60 + 15,
    pickupHoldSecondsLeft: 15 * 60,
    userCubbyId: "2C",
    rackId: "RACK-B1",
    riderName: "Imran K.",
    riderPhoneHint: "Assigned wave rider",
  },
  "WAVE-PG-NORTH-2230": {
    label: "10:30 PM North PG Hub Wave",
    windowLabel: "10:30 PM",
    etaLabel: "Switched to Eco Saver solo routing",
    initialSecondsLeft: 0,
    pickupHoldSecondsLeft: 0,
    userCubbyId: "—",
    rackId: "RACK-N1",
    riderName: "Direct dispatch",
    riderPhoneHint: "Below 3.0x batch gate",
  },
};

export const INITIAL_WAVE_ORDERS: WaveOrder[] = [
  {
    waveId: "WAVE-HOSTEL-B-2330",
    siteId: "SITE-HOSTEL-B",
    windowTime: "23:30",
    status: "OPEN",
    ordersCount: 4,
    minBatch: 3,
    targetBatch: 4.5,
    restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
    cubbyAssignments: {
      "ORD-401": "4A",
      "ORD-YOU": "4B",
      "ORD-403": "4C",
      "ORD-404": "4D",
    },
  },
  {
    waveId: "WAVE-HOSTEL-B-1300",
    siteId: "SITE-HOSTEL-B",
    windowTime: "13:00",
    status: "RACK_DROPPED",
    ordersCount: 5,
    minBatch: 3,
    targetBatch: 4.5,
    restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
    cubbyAssignments: {
      "ORD-SEED-1": "1A",
      "ORD-SEED-2": "1B",
      "ORD-YOU": "4B",
      "ORD-SEED-4": "4C",
      "ORD-SEED-5": "2A",
    },
  },
  {
    waveId: "WAVE-HOSTEL-B-2030",
    siteId: "SITE-HOSTEL-B",
    windowTime: "20:30",
    status: "LOCKED",
    ordersCount: 4,
    minBatch: 3,
    targetBatch: 4.5,
    restaurantIds: ["REST-EATRIGHT-01", "REST-PARATHA-01"],
    cubbyAssignments: {
      "ORD-201": "2A",
      "ORD-202": "2B",
      "ORD-YOU": "2C",
      "ORD-204": "2D",
    },
  },
  {
    waveId: "WAVE-PG-NORTH-2230",
    siteId: "SITE-PG-NORTH",
    windowTime: "22:30",
    status: "FALLBACK_ECO",
    ordersCount: 2,
    minBatch: 3,
    targetBatch: 4.5,
    restaurantIds: ["REST-MIDNIGHT-01"],
    cubbyAssignments: {},
  },
  {
    waveId: "WAVE-HOSTEL-A-2330",
    siteId: "SITE-HOSTEL-A",
    windowTime: "23:30",
    status: "OPEN",
    ordersCount: 5,
    minBatch: 3,
    targetBatch: 4.5,
    restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
    cubbyAssignments: {
      "ORD-A1": "1A",
      "ORD-A2": "1B",
      "ORD-A3": "1C",
      "ORD-A4": "1D",
      "ORD-A5": "2A",
    },
  },
  {
    waveId: "WAVE-HOSTEL-C-2330",
    siteId: "SITE-HOSTEL-C",
    windowTime: "23:30",
    status: "OPEN",
    ordersCount: 3,
    minBatch: 3,
    targetBatch: 4.5,
    restaurantIds: ["REST-99STORE-01", "REST-PARATHA-01"],
    cubbyAssignments: {
      "ORD-C1": "3A",
      "ORD-C2": "3B",
      "ORD-C3": "3C",
    },
  },
  {
    waveId: "WAVE-PG-SOUTH-2330",
    siteId: "SITE-PG-SOUTH",
    windowTime: "23:30",
    status: "OPEN",
    ordersCount: 2,
    minBatch: 3,
    targetBatch: 4.5,
    restaurantIds: ["REST-CHAAT-01"],
    cubbyAssignments: {},
  },
];

export const MEAL_SLOT_CONFIG: Array<{
  slot: MealSlot;
  label: string;
  timeLabel: string;
  cutoffMinutesLeft: number;
  eligible: boolean;
}> = [
  {
    slot: "DINNER",
    label: "Tonight's Dinner",
    timeLabel: "8:00 PM mess",
    cutoffMinutesLeft: 142,
    eligible: true,
  },
  {
    slot: "BREAKFAST",
    label: "Tomorrow Breakfast",
    timeLabel: "8:00 AM mess",
    cutoffMinutesLeft: 8 * 60 + 30,
    eligible: true,
  },
  {
    slot: "LUNCH",
    label: "Tomorrow Lunch",
    timeLabel: "12:30 PM mess",
    cutoffMinutesLeft: 13 * 60,
    eligible: true,
  },
  {
    slot: "SNACKS",
    label: "Evening Snacks",
    timeLabel: "5:00 PM mess",
    cutoffMinutesLeft: 84,
    eligible: false,
  },
];

export const INITIAL_MESS_SKIP_CREDITS: MessSkipCredit[] = [
  {
    studentId: DEMO_STUDENT.studentId,
    hostelId: DEMO_STUDENT.hostelId,
    mealSlot: "LUNCH",
    skippedAt: "2026-12-20T09:15:00.000+05:30",
    messSavedInr: PRICING_RULES.MESS_SKIP_SAVED_INR,
    contractorGainInr: PRICING_RULES.MESS_SKIP_CONTRACTOR_GAIN_INR,
    studentCreditInr: PRICING_RULES.MESS_SKIP_STUDENT_CREDIT_INR,
    status: "CREDITED",
  },
];

export const FOOD_CATALOG: CatalogFoodItem[] = [
  {
    itemId: "ITEM-ER-01",
    restaurantId: "REST-EATRIGHT-01",
    restaurantName: "EatRight Bowl Co.",
    clusterLabel: "Gate East Market",
    name: "Paneer Tikka Millet Bowl",
    description: "Charred paneer, foxtail millet, mint curd drizzle, cucumber & pickled onions.",
    priceInr: 149,
    isVeg: true,
    calories: 520,
    proteinG: 28,
    eatRightScore: 92,
    prepTimeMinutes: 11,
    is99Store: false,
    tags: ["EAT_RIGHT", "HIGH_PROTEIN"],
    imageUrl: "/images/eatright-bowl.jpg",
  },
  {
    itemId: "ITEM-ER-02",
    restaurantId: "REST-EATRIGHT-01",
    restaurantName: "EatRight Bowl Co.",
    clusterLabel: "Gate East Market",
    name: "Grilled Chicken Quinoa Bowl",
    description: "Herb-grilled chicken breast over tri-color quinoa with roasted peppers.",
    priceInr: 169,
    isVeg: false,
    calories: 540,
    proteinG: 39,
    eatRightScore: 95,
    prepTimeMinutes: 12,
    is99Store: false,
    tags: ["EAT_RIGHT", "HIGH_PROTEIN"],
    imageUrl: "/images/eatright-bowl.jpg",
  },
  {
    itemId: "ITEM-ER-03",
    restaurantId: "REST-EATRIGHT-01",
    restaurantName: "EatRight Bowl Co.",
    clusterLabel: "Gate East Market",
    name: "Rajma Brown Rice Macro Box",
    description: "Slow-simmered rajma with fiber-rich brown rice in a student ₹99 macro tray.",
    priceInr: 99,
    isVeg: true,
    calories: 460,
    proteinG: 19,
    eatRightScore: 89,
    prepTimeMinutes: 9,
    is99Store: true,
    tags: ["99_STORE", "EAT_RIGHT"],
    imageUrl: "/images/combo-99.jpg",
  },
  {
    itemId: "ITEM-99-01",
    restaurantId: "REST-99STORE-01",
    restaurantName: "99 Express Tiffins",
    clusterLabel: "Gate East Market",
    name: "Dal Tadka + 3 Phulka Combo",
    description: "Yellow jeera dal tadka, three soft whole-wheat phulkas, kachumber & pickle.",
    priceInr: 99,
    isVeg: true,
    calories: 490,
    proteinG: 16,
    eatRightScore: 82,
    prepTimeMinutes: 8,
    is99Store: true,
    tags: ["99_STORE", "EAT_RIGHT"],
    imageUrl: "/images/combo-99.jpg",
  },
  {
    itemId: "ITEM-99-03",
    restaurantId: "REST-99STORE-01",
    restaurantName: "99 Express Tiffins",
    clusterLabel: "Gate East Market",
    name: "Egg Curry + Jeera Rice Bowl",
    description: "Two-egg homestyle masala curry over aromatic jeera rice.",
    priceInr: 99,
    isVeg: false,
    calories: 530,
    proteinG: 22,
    eatRightScore: 80,
    prepTimeMinutes: 10,
    is99Store: true,
    tags: ["99_STORE", "LATE_NIGHT"],
    imageUrl: "/images/combo-99.jpg",
  },
  {
    itemId: "ITEM-PJ-02",
    restaurantId: "REST-PARATHA-01",
    restaurantName: "Hostel Paratha Junction",
    clusterLabel: "Gate East Market",
    name: "Paneer High-Protein Paratha",
    description: "Stuffed whole-wheat tandoori paratha served with chilled protein curd.",
    priceInr: 129,
    isVeg: true,
    calories: 590,
    proteinG: 25,
    eatRightScore: 78,
    prepTimeMinutes: 11,
    is99Store: false,
    tags: ["HIGH_PROTEIN", "LATE_NIGHT"],
    imageUrl: "/images/combo-99.jpg",
  },
];

export const INSTAMART_CATALOG: InstamartNightDropItem[] = [
  {
    skuId: "IM-BUNDLE-01",
    name: "Exam-Week Study Bundle",
    packSize: "Cold Brew + Protein Bar + Yogurt",
    category: "BUNDLE",
    priceInr: 198,
    mrpInr: 235,
    proteinG: 30,
    calories: 340,
    isBundle: true,
    bundleSummary: "3 night-drop picks · Clears ₹99 min cart",
    imageUrl: "/images/instamart-nightdrop.jpg",
  },
  {
    skuId: "IM-001",
    name: "Sleepy Owl Cold Brew Can",
    packSize: "250 ml",
    category: "DRINKS",
    priceInr: 99,
    mrpInr: 110,
    calories: 15,
    proteinG: 0,
    isBundle: false,
    imageUrl: "/images/instamart-nightdrop.jpg",
  },
  {
    skuId: "IM-004",
    name: "Whole Truth Cocoa Protein Bar",
    packSize: "52 g",
    category: "SNACKS",
    priceInr: 99,
    mrpInr: 105,
    calories: 215,
    proteinG: 20,
    isBundle: false,
    imageUrl: "/images/instamart-nightdrop.jpg",
  },
  {
    skuId: "IM-003",
    name: "Epigamia Greek Yogurt (Natural)",
    packSize: "150 g",
    category: "DAIRY",
    priceInr: 65,
    mrpInr: 70,
    calories: 110,
    proteinG: 10,
    isBundle: false,
    imageUrl: "/images/instamart-nightdrop.jpg",
  },
  {
    skuId: "IM-002",
    name: "Masala Instant Noodles 4-Pack",
    packSize: "280 g",
    category: "NOODLES",
    priceInr: 56,
    mrpInr: 60,
    calories: 300,
    proteinG: 7,
    isBundle: false,
    imageUrl: "/images/instamart-nightdrop.jpg",
  },
  {
    skuId: "IM-007",
    name: "Roasted Salted Makhana",
    packSize: "60 g",
    category: "SNACKS",
    priceInr: 79,
    mrpInr: 99,
    calories: 210,
    proteinG: 6,
    isBundle: false,
    imageUrl: "/images/instamart-nightdrop.jpg",
  },
];

const seededSplitRawMembers = [
  {
    userId: "STU-101",
    name: "Aarav Mehta (You)",
    items: ["Paneer Tikka Millet Bowl", "Sleepy Owl Cold Brew"],
    itemSubtotalInr: 248,
    upiStatus: "PAID" as const,
  },
  {
    userId: "STU-102",
    name: "Priya Nair",
    items: ["Grilled Chicken Quinoa Bowl"],
    itemSubtotalInr: 169,
    upiStatus: "PENDING" as const,
  },
  {
    userId: "STU-103",
    name: "Rohan Kulkarni",
    items: ["Dal Tadka + 3 Phulka Combo"],
    itemSubtotalInr: 99,
    upiStatus: "PENDING" as const,
  },
];

const seededSplitPricing = calculateWaveCartPricing({
  foodSubtotalInr: 149 + 169 + 99,
  instamartSubtotalInr: 99,
  mode: "WAVE",
  ordersCount: 3,
});

export const INITIAL_SQUAD_SPLIT: SquadSplitSession = {
  splitId: "SPLIT-DEMO-001",
  waveId: "WAVE-HOSTEL-B-2330",
  totalAmountInr: seededSplitPricing.totalPayableInr,
  members: allocateSquadSharesPaise(seededSplitRawMembers, seededSplitPricing.totalPayableInr),
  dineCashEarned: seededSplitPricing.dineCashEarnedInr,
};

export const INITIAL_COPILOT_MESSAGES: CopilotMessage[] = [
  {
    id: "MSG-001",
    role: "user",
    content: "Build a high-protein dinner wave for 3 friends in Block B and add Cold Brew for late-night studying.",
    timestampLabel: "11:21 PM",
  },
  {
    id: "MSG-002",
    role: "assistant",
    content:
      "Sorted your 11:30 PM Block B Wave! Clustered EatRight Bowl Co. + 99 Express Tiffins (< 0.4 km apart) with a ₹99 Cold Brew Night-Drop so delivery & packaging stay ₹0. Your squad split ledger is ready — 2 UPI handles are pending before lock.",
    timestampLabel: "11:21 PM",
    mode: "mock",
    toolTraces: [
      {
        traceId: "TR-101",
        server: "food",
        toolName: "search_menu",
        status: "OK",
        latencyMs: 118,
        args: { query: "high-protein bowls & 99 combo", siteId: "SITE-HOSTEL-B", maxDistanceKm: 2.0 },
        resultPreview: { restaurantsMatched: 2, topMatch: "EatRight Bowl Co. (92 EatRight score)" },
      },
      {
        traceId: "TR-102",
        server: "food",
        toolName: "update_food_cart",
        status: "OK",
        latencyMs: 142,
        args: { waveId: "WAVE-HOSTEL-B-2330", itemsCount: 3, foodSubtotalInr: 417 },
        resultPreview: { deliveryFeeInr: 0, packagingFeeInr: 0, flatCampusFeeInr: 5 },
      },
      {
        traceId: "TR-103",
        server: "im",
        toolName: "update_cart",
        status: "OK",
        latencyMs: 96,
        args: { skuId: "IM-001", name: "Sleepy Owl Cold Brew Can", priceInr: 99 },
        resultPreview: { minCartThresholdInr: 99, instamartMinCartSatisfied: true },
      },
    ],
    suggestedAction: {
      label: "Open thermal rack pass",
      href: "/pickup/WAVE-HOSTEL-B-2330",
    },
  },
];

/** Deterministic per-cubby 6-digit mock OTP so every cubby validates uniquely. */
export function deriveMockCubbyOtp(rackId: string, cubbyId: string): string {
  const seed = `${rackId}:${cubbyId}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = (Math.abs(hash) % 900000) + 100000;
  return String(num);
}

export function buildRackCubbies(rackId: string, waveId: string): RackCubby[] {
  const letters = ["A", "B", "C", "D"];
  const cubbies: RackCubby[] = [];
  const occupiedMap: Record<string, { label: string; waveId: string; status: RackCubby["status"] }> = {
    "1A": { label: "Room B-204", waveId: "WAVE-HOSTEL-B-1300", status: "DROPPED" },
    "1B": { label: "Room B-211", waveId: "WAVE-HOSTEL-B-1300", status: "DROPPED" },
    "2C": { label: "Room B-309", waveId: "WAVE-HOSTEL-B-2030", status: "ASSIGNED" },
    "4A": { label: "Priya N.", waveId, status: "DROPPED" },
    "4B": { label: "Aarav M. (You)", waveId, status: "DROPPED" },
    "4C": { label: "Rohan K.", waveId, status: "DROPPED" },
    "4D": { label: "Room B-412", waveId, status: "ASSIGNED" },
  };

  for (let row = 1; row <= 6; row += 1) {
    for (const col of letters) {
      const cubbyId = `${row}${col}`;
      const seeded = occupiedMap[cubbyId];
      const isUser = cubbyId === "4B";
      cubbies.push({
        cubbyId,
        row,
        col,
        status: seeded?.status ?? "AVAILABLE",
        waveId: seeded?.waveId ?? null,
        studentLabel: seeded?.label ?? null,
        sealToken: isUser ? `SEAL-${rackId}-4B-9F2A7C1D` : seeded ? `SEAL-${rackId}-${cubbyId}-3E81` : null,
        otp: seeded ? deriveMockCubbyOtp(rackId, cubbyId) : null,
        tamperSealVerified: Boolean(seeded),
        dropPhotoUrl: isUser ? "/images/seal-proof-4b.jpg" : null,
        droppedAtLabel: seeded?.status === "DROPPED" ? "11:28 PM" : null,
        unlockedAt: null,
      });
    }
  }
  return cubbies;
}

export const HOSTEL_LEADERBOARD: ArenaLeaderboardRow[] = [
  {
    id: "SITE-HOSTEL-A",
    rank: 1,
    name: "Block A Girls Hostel",
    subtitle: "5.1x avg wave batching · 142 EatRight bowls/wk",
    eatRightScore: 94,
    batchMultiplier: 5.1,
    streakWaves: 14,
    savingsInr: 12480,
  },
  {
    id: "SITE-HOSTEL-B",
    rank: 2,
    name: "Block B Main Gate",
    subtitle: "4.6x avg wave batching · 128 EatRight bowls/wk",
    eatRightScore: 90,
    batchMultiplier: 4.6,
    streakWaves: 9,
    savingsInr: 10920,
    isCurrentUserOrHostel: true,
  },
  {
    id: "SITE-HOSTEL-C",
    rank: 3,
    name: "Block C Engineering Hostel",
    subtitle: "4.2x avg wave batching · 96 EatRight bowls/wk",
    eatRightScore: 84,
    batchMultiplier: 4.2,
    streakWaves: 7,
    savingsInr: 8650,
  },
  {
    id: "SITE-PG-NORTH",
    rank: 4,
    name: "North Campus PG Hub",
    subtitle: "3.4x avg wave batching · 54 EatRight bowls/wk",
    eatRightScore: 76,
    batchMultiplier: 3.4,
    streakWaves: 4,
    savingsInr: 4180,
  },
  {
    id: "SITE-PG-SOUTH",
    rank: 5,
    name: "South Gate Scholar PG",
    subtitle: "3.1x avg wave batching · 41 EatRight bowls/wk",
    eatRightScore: 73,
    batchMultiplier: 3.1,
    streakWaves: 3,
    savingsInr: 2940,
  },
];

export const STUDENT_LEADERBOARD: ArenaLeaderboardRow[] = [
  {
    id: "STU-104",
    rank: 1,
    name: "Ananya Iyer",
    subtitle: "Block A · 14-wave streak",
    eatRightScore: 95,
    batchMultiplier: 5.1,
    streakWaves: 14,
    savingsInr: 1180,
  },
  {
    id: "STU-102",
    rank: 2,
    name: "Priya Nair",
    subtitle: "Block B · 12-wave streak",
    eatRightScore: 93,
    batchMultiplier: 4.8,
    streakWaves: 12,
    savingsInr: 990,
  },
  {
    id: "STU-101",
    rank: 3,
    name: "Aarav Mehta (You)",
    subtitle: "Block B · 9-wave streak",
    eatRightScore: 88,
    batchMultiplier: 4.6,
    streakWaves: 9,
    savingsInr: 845,
    isCurrentUserOrHostel: true,
  },
  {
    id: "STU-103",
    rank: 4,
    name: "Rohan Kulkarni",
    subtitle: "Block B · 5-wave streak",
    eatRightScore: 76,
    batchMultiplier: 4.1,
    streakWaves: 5,
    savingsInr: 520,
  },
  {
    id: "STU-105",
    rank: 5,
    name: "Kabir Sharma",
    subtitle: "North PG · 4-wave streak",
    eatRightScore: 72,
    batchMultiplier: 3.3,
    streakWaves: 4,
    savingsInr: 390,
  },
];

export const DINECASH_OFFERS: DineCashOffer[] = [
  {
    offerId: "OFF-DO-01",
    server: "dineout",
    title: "Flat ₹150 off weekend brunch",
    venue: "Third Wave Coffee · Koramangala",
    subtitle: "Valid Sat–Sun on dine-in bills above ₹399",
    costInr: 30,
    valueLabel: "₹150 value",
    windowLabel: "This weekend",
    tag: "Dineout pass",
  },
  {
    offerId: "OFF-DO-02",
    server: "dineout",
    title: "25% off squad pizza table",
    venue: "Brik Oven · Campus Lane",
    subtitle: "For squads of 3+ with verified student ID",
    costInr: 40,
    valueLabel: "25% off bill",
    windowLabel: "Fri–Sun nights",
    tag: "Squad table",
  },
  {
    offerId: "OFF-DO-03",
    server: "dineout",
    title: "Free cold brew with millet bowl",
    venue: "EatRight Cafe · East Gate",
    subtitle: "Show QR at counter between 12–6 PM",
    costInr: 20,
    valueLabel: "₹120 drink",
    windowLabel: "Any weekend",
    tag: "EatRight perk",
  },
  {
    offerId: "OFF-SC-01",
    server: "scenes",
    title: "Indie Rooftop Acoustic Night",
    venue: "Campus Amphitheatre Lawn",
    subtitle: "Priority student entry + 1 mocktail token",
    costInr: 50,
    valueLabel: "1 VIP pass",
    windowLabel: "Sat 7:30 PM",
    tag: "Live music",
  },
  {
    offerId: "OFF-SC-02",
    server: "scenes",
    title: "Late-Night Stand-Up Jam",
    venue: "Auditorium Studio B",
    subtitle: "2 front-row seats featuring campus comics",
    costInr: 40,
    valueLabel: "2 seats",
    windowLabel: "Fri 9:00 PM",
    tag: "Comedy",
  },
  {
    offerId: "OFF-SC-03",
    server: "scenes",
    title: "Sunday Run Club + Breakfast",
    venue: "Main Gate Track",
    subtitle: "5 km pace group + post-run Greek yogurt cup",
    costInr: 20,
    valueLabel: "Entry + cup",
    windowLabel: "Sun 6:30 AM",
    tag: "Community",
  },
];

export const QUICK_COPILOT_PROMPTS = [
  "Split late-night bowls for 3 in Block B",
  "Add Cold Brew + Protein Bar under ₹200",
  "Check 3.0x fallback gate for 11:30 PM wave",
  "Find weekend Dineout & Scenes for my DineCash",
];
