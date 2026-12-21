import {
  CampusSiteSchema,
  MESS_SKIP_RULES,
  MessSkipCreditSchema,
  PRICING_RULES,
  SquadSplitSessionSchema,
  WAVE_RULES,
  WaveOrderSchema,
} from "@campus-pulse/contracts";
import type { ExamNightSeedPayload } from "../types.js";

/**
 * Generates the deterministic, contract-verified Exam-Night Wave showcase
 * scenario (`EXAM-NIGHT-BLOCK-B-2315`) for POST /demo/seed-exam-night.
 */
export function seedExamNightScenario(): ExamNightSeedPayload {
  const site = CampusSiteSchema.parse({
    siteId: "SITE-HOSTEL-B",
    name: "Block B Main Gate",
    type: "HOSTEL",
    gateRackId: "RACK-B-01",
    totalCubbies: 24,
    activeWaveWindows: [...WAVE_RULES.waveWindows, "23:15"],
  });

  const waveLocked = WaveOrderSchema.parse({
    waveId: "WAVE-HOSTEL-B-2315",
    siteId: site.siteId,
    windowTime: "23:15",
    status: "LOCKED",
    ordersCount: 4,
    minBatch: WAVE_RULES.minBatch,
    targetBatch: WAVE_RULES.targetBatch,
    restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
    cubbyAssignments: {
      "ORD-EXAM-01": "4A",
      "ORD-EXAM-02": "4C",
      "ORD-EXAM-03": "4D",
      "ORD-EXAM-04": "5A",
    },
  });

  const waveCompleted = WaveOrderSchema.parse({
    waveId: "WAVE-HOSTEL-B-2315",
    siteId: site.siteId,
    windowTime: "23:15",
    status: "RACK_DROPPED",
    ordersCount: 5,
    minBatch: WAVE_RULES.minBatch,
    targetBatch: WAVE_RULES.targetBatch,
    restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
    cubbyAssignments: {
      "ORD-EXAM-01": "4A",
      "ORD-EXAM-02": "4C",
      "ORD-EXAM-03": "4D",
      "ORD-EXAM-04": "5A",
      "ORD-EXAM-05": "4B",
    },
  });

  const squadMembersCount = 4;
  const squadSplit = SquadSplitSessionSchema.parse({
    splitId: "SPLIT-EXAM-B-2315",
    waveId: waveLocked.waveId,
    totalAmountInr: 800.6,
    members: [
      {
        userId: "STU-101",
        name: "Aarav Mehta",
        items: [
          {
            skuId: "ITEM-ER-02",
            name: "EatRight Paneer Roll",
            quantity: 1,
            unitPriceInr: 160,
          },
          {
            skuId: "IM-SNACK-01",
            name: "Roasted Foxnut Pack",
            quantity: 1,
            unitPriceInr: 40.15,
          },
        ],
        shareInr: 200.15,
        upiStatus: "PAID",
      },
      {
        userId: "STU-102",
        name: "Priya Nair",
        items: [
          {
            skuId: "ITEM-ER-01",
            name: "Paneer Tikka Millet Bowl",
            quantity: 1,
            unitPriceInr: 149,
          },
          {
            skuId: "IM-ORS-500",
            name: "Electrolyte Hydration Drink",
            quantity: 1,
            unitPriceInr: 49,
          },
          {
            skuId: "FEE-CAMPUS-SHARE",
            name: "Campus Wave Flat Fee Share",
            quantity: 1,
            unitPriceInr: 2.15,
          },
        ],
        shareInr: 200.15,
        upiStatus: "PAID",
      },
      {
        userId: "STU-103",
        name: "Rohan Kulkarni",
        items: [
          {
            skuId: "ITEM-99-01",
            name: "Dal Tadka + 3 Phulka Combo",
            quantity: 1,
            unitPriceInr: 99,
          },
          {
            skuId: "IM-MAGGI-4PK",
            name: "Masala Instant Noodles (4-Pack)",
            quantity: 1,
            unitPriceInr: 56,
          },
          {
            skuId: "IM-COLDCOFFEE-250",
            name: "Cold Coffee Can",
            quantity: 1,
            unitPriceInr: 45.15,
          },
        ],
        shareInr: 200.15,
        upiStatus: "PAID",
      },
      {
        userId: "STU-104",
        name: "Ananya Iyer",
        items: [
          {
            skuId: "ITEM-ER-02",
            name: "EatRight Paneer Roll",
            quantity: 1,
            unitPriceInr: 160,
          },
          {
            skuId: "IM-CHAI-200",
            name: "Filter Coffee Flask (200 ml)",
            quantity: 1,
            unitPriceInr: 40.15,
          },
        ],
        shareInr: 200.15,
        upiStatus: "PAID",
      },
    ],
    dineCashEarned: squadMembersCount * PRICING_RULES.dineCashEarnedPerOrderInr,
  });

  const messSkipCredits = [
    MessSkipCreditSchema.parse({
      studentId: "STU-101",
      hostelId: site.siteId,
      mealSlot: "DINNER",
      skippedAt: "2026-12-20T15:30:00.000+05:30",
      messSavedInr: MESS_SKIP_RULES.messSavedInr,
      contractorGainInr: MESS_SKIP_RULES.contractorGainInr,
      studentCreditInr: MESS_SKIP_RULES.studentCreditInr,
      status: "CREDITED",
    }),
    MessSkipCreditSchema.parse({
      studentId: "STU-105",
      hostelId: site.siteId,
      mealSlot: "DINNER",
      skippedAt: "2026-12-20T16:10:00.000+05:30",
      messSavedInr: MESS_SKIP_RULES.messSavedInr,
      contractorGainInr: MESS_SKIP_RULES.contractorGainInr,
      studentCreditInr: MESS_SKIP_RULES.studentCreditInr,
      status: "REDEEMED",
    }),
  ];

  const rackDrop = {
    rackId: site.gateRackId,
    cubbyId: "4B",
    fifthFriendOrderId: "ORD-EXAM-05",
    fifthFriendStudentId: "STU-105",
    fifthFriendName: "Kabir Verma",
    dropDurationMinutes: 5,
    pickupWindowMinutes: WAVE_RULES.rackPickupWindowMinutes,
    tamperSealVerified: true,
    sealToken: "SEAL-RACK-B-01-4B-2315",
  };

  const waveDineCashTotal =
    waveCompleted.ordersCount * PRICING_RULES.dineCashEarnedPerOrderInr;

  const weekendRedemption = {
    platform: "Swiggy Scenes + Dineout",
    venueName: "North Campus Comedy & Bistro",
    slotLabel: "Saturday 20:00",
    dineCashEarnedWaveInr: waveDineCashTotal,
    dineCashRedeemedInr: waveDineCashTotal,
    baseBillInr: 980,
    netPayableInr: 980 - waveDineCashTotal,
    status: "REDEEMED" as const,
  };

  const timeline = [
    {
      step: 1,
      title: "4/5 orders locked",
      timestamp: "2026-12-20T23:15:00.000+05:30",
      status: "LOCKED",
      detail:
        "Block B Main Gate (SITE-HOSTEL-B) 23:15 Exam-Night Wave locked with 4 squad orders across REST-EATRIGHT-01 & REST-99STORE-01.",
    },
    {
      step: 2,
      title: "5th friend joins",
      timestamp: "2026-12-20T23:16:30.000+05:30",
      status: "BATCH_BOOSTED",
      detail:
        "Kabir Verma (STU-105) joins ORD-EXAM-05 before dispatch, pushing wave batch to 5 orders and redeeming Rs 45 Mess-Skip credit.",
    },
    {
      step: 3,
      title: "Rs 200.15 UPI split",
      timestamp: "2026-12-20T23:18:00.000+05:30",
      status: "PAID",
      detail:
        "SquadSplitSession SPLIT-EXAM-B-2315 settled: 4 members x Rs 200.15 = Rs 800.60 (UPI PAID), earning Rs 40 squad DineCash (+Rs 10 for ORD-EXAM-05).",
    },
    {
      step: 4,
      title: "5-min Cubby #4B drop",
      timestamp: "2026-12-20T23:32:00.000+05:30",
      status: "RACK_DROPPED",
      detail:
        "Consolidated wave drop completed at RACK-B-01 in 5 min; ORD-EXAM-05 secured in Cubby #4B with tamper seal SEAL-RACK-B-01-4B-2315 verified.",
    },
    {
      step: 5,
      title: "Weekend Scenes+Dineout DineCash redemption",
      timestamp: "2026-12-26T20:00:00.000+05:30",
      status: "REDEEMED",
      detail:
        "Rs 50 Wave DineCash (5 x Rs 10) redeemed on Swiggy Scenes + Dineout at North Campus Comedy & Bistro (Saturday 20:00): Rs 980 -> Rs 930 net.",
    },
  ];

  return {
    scenarioId: "EXAM-NIGHT-BLOCK-B-2315",
    seededAt: "2026-12-20T23:15:00.000+05:30",
    site,
    waveLocked,
    waveCompleted,
    squadSplit,
    messSkipCredits,
    rackDrop,
    weekendRedemption,
    timeline,
  };
}
