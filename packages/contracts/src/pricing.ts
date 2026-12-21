import {
  CAMPUS_TZ_OFFSET_ISO,
  CAMPUS_TZ_OFFSET_MINUTES,
  MEAL_SLOT_TIMES_IST,
  PRICING_RULES,
  type MealSlot,
} from "./constants.js";
import type { GeoPoint, PricingBreakdown } from "./schemas.js";

/** Round currency amounts deterministically to 2 decimal places (INR paise). */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Great-circle Haversine distance in kilometers between two GPS points.
 * Used to enforce the 2.0 km adjacent-kitchen clustering rule.
 */
export function haversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return round2(2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(h))));
}

export interface CalculateWavePricingInput {
  foodSubtotalInr: number;
  instamartSubtotalInr?: number;
  mode?: "WAVE" | "FALLBACK_ECO";
  applyMessCreditInr?: number;
  ordersCount?: number;
}

/**
 * Shared Campus Pulse checkout pricing calculator.
 *
 * Tax & fee basis (documented for CFO / Phase 5 telemetry parity):
 * - Wave mode: delivery = Rs 0, packaging = Rs 0, flat campus fee = Rs 5.
 * - Fallback Eco mode: baseline delivery = Rs 29, packaging = Rs 12, flat campus fee = Rs 0.
 * - Delivery GST (5%) and Gig Welfare Cess (3%) apply to `taxBaseInr = deliveryFeeInr + flatCampusFeeInr`.
 * - DineCash earned = Rs 10 per order (Wave mode only).
 * - Instamart Min Cart = Rs 99 whenever any Instamart SKU is present (`instamartSubtotalInr > 0`).
 */
export function calculateWavePricing(input: CalculateWavePricingInput): PricingBreakdown {
  const mode = input.mode ?? "WAVE";
  const foodSubtotalInr = round2(Math.max(0, input.foodSubtotalInr));
  const instamartSubtotalInr = round2(Math.max(0, input.instamartSubtotalInr ?? 0));
  const subtotalInr = round2(foodSubtotalInr + instamartSubtotalInr);
  const ordersCount = Math.max(1, input.ordersCount ?? 1);

  const deliveryFeeInr =
    mode === "WAVE" ? PRICING_RULES.waveDeliveryFeeInr : PRICING_RULES.fallbackEcoDeliveryFeeInr;
  const packagingFeeInr =
    mode === "WAVE" ? PRICING_RULES.wavePackagingFeeInr : PRICING_RULES.fallbackEcoPackagingFeeInr;
  const flatCampusFeeInr = mode === "WAVE" ? PRICING_RULES.flatCampusFeeInr : 0;

  const taxBaseInr = round2(deliveryFeeInr + flatCampusFeeInr);
  const deliveryGstInr = round2(taxBaseInr * PRICING_RULES.deliveryGstRate);
  const gigWelfareCessInr = round2(taxBaseInr * PRICING_RULES.gigWelfareCessRate);

  const grossPayableInr = round2(
    subtotalInr + deliveryFeeInr + packagingFeeInr + flatCampusFeeInr + deliveryGstInr + gigWelfareCessInr
  );

  const creditsAppliedInr = round2(Math.min(Math.max(0, input.applyMessCreditInr ?? 0), grossPayableInr));
  const totalPayableInr = round2(Math.max(0, grossPayableInr - creditsAppliedInr));
  const dineCashEarnedInr =
    mode === "WAVE" ? round2(PRICING_RULES.dineCashEarnedPerOrderInr * ordersCount) : 0;

  const instamartMinCartSatisfied =
    instamartSubtotalInr === 0 || instamartSubtotalInr >= PRICING_RULES.instamartMinCartInr;

  // Compare student out-of-pocket fees (excluding credits & items) vs Fallback Eco baseline.
  const waveFeeStack = round2(
    PRICING_RULES.waveDeliveryFeeInr +
      PRICING_RULES.wavePackagingFeeInr +
      PRICING_RULES.flatCampusFeeInr +
      PRICING_RULES.flatCampusFeeInr * (PRICING_RULES.deliveryGstRate + PRICING_RULES.gigWelfareCessRate)
  );
  const ecoFeeStack = round2(
    PRICING_RULES.fallbackEcoDeliveryFeeInr +
      PRICING_RULES.fallbackEcoPackagingFeeInr +
      PRICING_RULES.fallbackEcoDeliveryFeeInr *
        (PRICING_RULES.deliveryGstRate + PRICING_RULES.gigWelfareCessRate)
  );
  const studentSavingsVsEcoInr = mode === "WAVE" ? round2(ecoFeeStack - waveFeeStack) : 0;

  return {
    mode,
    foodSubtotalInr,
    instamartSubtotalInr,
    subtotalInr,
    deliveryFeeInr,
    packagingFeeInr,
    flatCampusFeeInr,
    taxBaseInr,
    deliveryGstRate: PRICING_RULES.deliveryGstRate,
    deliveryGstInr,
    gigWelfareCessRate: PRICING_RULES.gigWelfareCessRate,
    gigWelfareCessInr,
    creditsAppliedInr,
    totalPayableInr,
    dineCashEarnedInr,
    instamartMinCartSatisfied,
    studentSavingsVsEcoInr,
  };
}

/** Format a Date into IST YYYY-MM-DD. */
export function toIstDateString(date: Date): string {
  const shifted = new Date(date.getTime() + CAMPUS_TZ_OFFSET_MINUTES * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Format a Date into IST YYYY-MM month key (used for max 15 mess skips/month). */
export function toIstMonthKey(date: Date): string {
  return toIstDateString(date).slice(0, 7);
}

/** Format a Date as an ISO-8601 string anchored in IST (+05:30). */
export function toIstIsoString(date: Date): string {
  const shifted = new Date(date.getTime() + CAMPUS_TZ_OFFSET_MINUTES * 60 * 1000);
  const iso = shifted.toISOString().slice(0, 19);
  const ms = String(shifted.getUTCMilliseconds()).padStart(3, "0");
  return `${iso}.${ms}${CAMPUS_TZ_OFFSET_ISO}`;
}

/** Build an IST Date for a YYYY-MM-DD and HH:mm pair. */
export function buildIstDateTime(dateYYYYMMDD: string, timeHHmm: string): Date {
  return new Date(`${dateYYYYMMDD}T${timeHHmm}:00.000${CAMPUS_TZ_OFFSET_ISO}`);
}

/**
 * Compute the next occurrence of a wave window (HH:mm in IST) relative to `now`.
 * Note: "00:00" maps to midnight at the start of the next day if `now` is past 00:00.
 */
export function resolveWaveCloseTime(windowTime: string, now: Date, explicitDate?: string): Date {
  if (explicitDate) {
    return buildIstDateTime(explicitDate, windowTime);
  }
  const todayIst = toIstDateString(now);
  const candidate = buildIstDateTime(todayIst, windowTime);
  if (candidate.getTime() <= now.getTime()) {
    const nextDay = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    return buildIstDateTime(toIstDateString(nextDay), windowTime);
  }
  return candidate;
}

/** Resolve default meal start timestamp in IST for a given mealSlot and optional mealDate. */
export function resolveMealStartTime(mealSlot: MealSlot, skippedAt: Date, mealDate?: string): Date {
  const targetDate = mealDate ?? toIstDateString(skippedAt);
  return buildIstDateTime(targetDate, MEAL_SLOT_TIMES_IST[mealSlot]);
}
