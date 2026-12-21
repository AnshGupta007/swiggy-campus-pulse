/**
 * Frozen domain rules and pricing constants shared across all Campus Pulse phases.
 * Do not modify without updating OpenAPI and downstream phase consumers.
 */

export const SWIGGY_MCP_MODES = ["mock", "live"] as const;
export type SwiggyMcpMode = (typeof SWIGGY_MCP_MODES)[number];

export const SITE_TYPES = ["HOSTEL", "PG_HUB"] as const;
export type SiteType = (typeof SITE_TYPES)[number];

export const WAVE_STATUSES = [
  "OPEN",
  "LOCKED",
  "FALLBACK_ECO",
  "DISPATCHED",
  "RACK_DROPPED",
] as const;
export type WaveStatus = (typeof WAVE_STATUSES)[number];

export const UPI_STATUSES = ["PENDING", "PAID"] as const;
export type UpiStatus = (typeof UPI_STATUSES)[number];

export const MESS_SKIP_STATUSES = ["CREDITED", "REDEEMED"] as const;
export type MessSkipStatus = (typeof MESS_SKIP_STATUSES)[number];

export const MEAL_SLOTS = ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

export const WAVE_WINDOWS = ["13:00", "17:30", "20:30", "22:30", "00:00"] as const;
export type WaveWindow = (typeof WAVE_WINDOWS)[number];

/** Standard IST offset (+05:30) in minutes for campus hostel & wave schedules. */
export const CAMPUS_TZ_OFFSET_MINUTES = 330;
export const CAMPUS_TZ_OFFSET_ISO = "+05:30";

/** Frozen pricing rules (INR). */
export const PRICING_RULES = {
  waveDeliveryFeeInr: 0,
  wavePackagingFeeInr: 0,
  flatCampusFeeInr: 5,
  dineCashEarnedPerOrderInr: 10,
  instamartMinCartInr: 99,
  deliveryGstRate: 0.05,
  gigWelfareCessRate: 0.03,
  /** Fallback Eco Saver baseline delivery fee when a wave drops below 3 orders. */
  fallbackEcoDeliveryFeeInr: 29,
  fallbackEcoPackagingFeeInr: 12,
} as const;

/** Frozen Wave batching, clustering, and thermal rack SLA rules. */
export const WAVE_RULES = {
  minBatch: 3 as const,
  targetBatch: 4.5 as const,
  windowDurationMinutes: 15,
  nudgeLeadMinutes: 5,
  maxKitchensPerWave: 2,
  maxKitchenDistanceKm: 2.0,
  rackPickupWindowMinutes: 15,
  waveWindows: WAVE_WINDOWS,
} as const;

/** Frozen Mess-Skip credit booster economics and guardrails. */
export const MESS_SKIP_RULES = {
  cutoffHoursBeforeMeal: 2,
  maxSkipsPerMonth: 15,
  messSavedInr: 65 as const,
  contractorGainInr: 35 as const,
  messFundContributionInr: 30 as const,
  brandCoFundInr: 15 as const,
  studentCreditInr: 45 as const,
  creditExpiryDays: 14,
} as const;

/** Default residential hostel meal timings in IST (HH:mm). */
export const MEAL_SLOT_TIMES_IST: Record<MealSlot, string> = {
  BREAKFAST: "08:00",
  LUNCH: "12:30",
  SNACKS: "17:00",
  DINNER: "20:00",
};

/** Brand tokens shared with student-web / ops-web phases. */
export const BRAND_COLORS = {
  swiggyOrange: "#FC8019",
  charcoal: "#1C1C24",
} as const;
