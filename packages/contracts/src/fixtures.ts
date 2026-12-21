import { MESS_SKIP_RULES, WAVE_RULES } from "./constants.js";
import type {
  CampusSite,
  GeoPoint,
  InstamartSku,
  MessSkipCredit,
  SquadSplitSession,
  WaveOrder,
  WavePartnerRestaurant,
} from "./schemas.js";

/**
 * Deterministic mock fixtures shared across offline phases.
 * Matches Phase 1 wave-engine seed expectations and contracts tests.
 */

export const CAMPUS_SITES: CampusSite[] = [
  {
    siteId: "SITE-HOSTEL-B",
    name: "Block B Main Gate",
    type: "HOSTEL",
    gateRackId: "RACK-B-01",
    totalCubbies: 24,
    activeWaveWindows: [...WAVE_RULES.waveWindows],
  },
  {
    siteId: "SITE-HOSTEL-A",
    name: "Block A North Hostel",
    type: "HOSTEL",
    gateRackId: "RACK-A-01",
    totalCubbies: 24,
    activeWaveWindows: [...WAVE_RULES.waveWindows],
  },
  {
    siteId: "SITE-PG-NORTH",
    name: "North Campus PG Hub",
    type: "PG_HUB",
    gateRackId: "RACK-PG-01",
    totalCubbies: 24,
    activeWaveWindows: [...WAVE_RULES.waveWindows],
  },
];

export const CAMPUS_SITE_COORDS: Record<string, GeoPoint> = {
  "SITE-HOSTEL-B": { lat: 12.9716, lng: 77.5946 },
  "SITE-HOSTEL-A": { lat: 12.9731, lng: 77.5958 },
  "SITE-PG-NORTH": { lat: 12.9765, lng: 77.5982 },
};

export const WAVE_PARTNER_RESTAURANTS: WavePartnerRestaurant[] = [
  {
    restaurantId: "REST-EATRIGHT-01",
    name: "EatRight Campus Kitchen",
    cuisine: "Healthy Bowls & Rolls",
    tags: ["EAT_RIGHT", "HIGH_PROTEIN"],
    clusterLabel: "North Gate Cluster",
    geo: { lat: 12.9722, lng: 77.5951 },
    rating: 4.5,
    avgPrepMinutes: 16,
    menu: [
      {
        itemId: "ITEM-ER-01",
        name: "Paneer Tikka Millet Bowl",
        priceInr: 149,
        category: "BOWL",
        isVeg: true,
        calories: 520,
        proteinG: 26,
        eatRightScore: 93,
        prepTimeMinutes: 15,
        is99Store: false,
      },
      {
        itemId: "ITEM-ER-02",
        name: "EatRight Paneer Roll",
        priceInr: 160,
        category: "MEAL",
        isVeg: true,
        calories: 430,
        proteinG: 22,
        eatRightScore: 90,
        prepTimeMinutes: 12,
        is99Store: false,
      },
    ],
  },
  {
    restaurantId: "REST-99STORE-01",
    name: "99-Store Campus Thali",
    cuisine: "North Indian",
    tags: ["99_STORE", "LATE_NIGHT"],
    clusterLabel: "North Gate Cluster",
    geo: { lat: 12.9742, lng: 77.5968 },
    rating: 4.3,
    avgPrepMinutes: 14,
    menu: [
      {
        itemId: "ITEM-99-01",
        name: "Dal Tadka + 3 Phulka Combo",
        priceInr: 99,
        category: "COMBO",
        isVeg: true,
        calories: 540,
        proteinG: 18,
        eatRightScore: 84,
        prepTimeMinutes: 12,
        is99Store: true,
      },
    ],
  },
  {
    restaurantId: "REST-MIDNIGHT-01",
    name: "Midnight Outer-Ring Grill",
    cuisine: "Biryani & Grills",
    tags: ["LATE_NIGHT"],
    clusterLabel: "Outer Ring (>2 km)",
    geo: { lat: 12.9995, lng: 77.6285 },
    rating: 4.2,
    avgPrepMinutes: 22,
    menu: [
      {
        itemId: "ITEM-MN-01",
        name: "Smoked Chicken Biryani",
        priceInr: 199,
        category: "MEAL",
        isVeg: false,
        calories: 690,
        proteinG: 31,
        eatRightScore: 72,
        prepTimeMinutes: 20,
        is99Store: false,
      },
    ],
  },
];

export const INSTAMART_NIGHT_DROP_SKUS: InstamartSku[] = [
  {
    skuId: "IM-COLDCOFFEE-250",
    name: "Cold Coffee Can",
    category: "DRINKS",
    packSize: "250 ml",
    priceInr: 59,
    mrpInr: 65,
    isNightDrop: true,
    inStock: true,
    calories: 140,
    proteinG: 5,
  },
  {
    skuId: "IM-MAGGI-4PK",
    name: "Masala Instant Noodles (4-Pack)",
    category: "NOODLES",
    packSize: "280 g",
    priceInr: 56,
    mrpInr: 60,
    isNightDrop: true,
    inStock: true,
  },
  {
    skuId: "IM-ORS-500",
    name: "Electrolyte Hydration Drink",
    category: "RECOVERY",
    packSize: "500 ml",
    priceInr: 49,
    mrpInr: 55,
    isNightDrop: true,
    inStock: true,
  },
];

export const MOCK_WAVE_ORDERS: WaveOrder[] = [
  {
    waveId: "WAVE-HOSTEL-B-2030",
    siteId: "SITE-HOSTEL-B",
    windowTime: "20:30",
    status: "OPEN",
    ordersCount: 4,
    minBatch: WAVE_RULES.minBatch,
    targetBatch: WAVE_RULES.targetBatch,
    restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
    cubbyAssignments: {
      "ORD-SEED-01": "1A",
      "ORD-SEED-02": "1B",
    },
  },
  {
    waveId: "WAVE-PG-NORTH-2230",
    siteId: "SITE-PG-NORTH",
    windowTime: "22:30",
    status: "OPEN",
    ordersCount: 2,
    minBatch: WAVE_RULES.minBatch,
    targetBatch: WAVE_RULES.targetBatch,
    restaurantIds: ["REST-99STORE-01"],
    cubbyAssignments: {},
  },
];

export const MOCK_SQUAD_SPLITS: SquadSplitSession[] = [
  {
    splitId: "SPLIT-SEED-01",
    waveId: "WAVE-HOSTEL-B-2030",
    totalAmountInr: 800.6,
    members: [
      {
        userId: "STU-101",
        name: "Aarav Mehta",
        items: [{ skuId: "ITEM-ER-02", name: "EatRight Paneer Roll", quantity: 1, unitPriceInr: 160 }],
        shareInr: 200.15,
        upiStatus: "PENDING",
      },
      {
        userId: "STU-102",
        name: "Priya Nair",
        items: [{ skuId: "ITEM-ER-02", name: "EatRight Paneer Roll", quantity: 1, unitPriceInr: 160 }],
        shareInr: 200.15,
        upiStatus: "PENDING",
      },
    ],
    dineCashEarned: 20,
  },
];

export const MOCK_MESS_SKIP_CREDITS: MessSkipCredit[] = [
  {
    studentId: "STU-101",
    hostelId: "SITE-HOSTEL-B",
    mealSlot: "DINNER",
    skippedAt: "2026-12-20T15:30:00.000+05:30",
    messSavedInr: MESS_SKIP_RULES.messSavedInr,
    contractorGainInr: MESS_SKIP_RULES.contractorGainInr,
    studentCreditInr: MESS_SKIP_RULES.studentCreditInr,
    status: "CREDITED",
  },
];

/** Generate row/column thermal rack cubby labels (e.g., 1A..1D, ..., 4B, ..., 6D). */
export function generateRackCubbyIds(totalCubbies: number, columnsPerRow = 4): string[] {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const ids: string[] = [];
  for (let i = 0; i < totalCubbies; i += 1) {
    const row = Math.floor(i / columnsPerRow) + 1;
    const col = letters[i % columnsPerRow] ?? String((i % columnsPerRow) + 1);
    ids.push(`${row}${col}`);
  }
  return ids;
}
