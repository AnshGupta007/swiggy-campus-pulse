import {
  PRICING_RULES,
  fromPaise,
  toPaise,
  type SquadSplitMember,
} from "./contracts";

export interface WaveCartPricingInput {
  foodSubtotalInr: number;
  instamartSubtotalInr?: number;
  mode?: "WAVE" | "FALLBACK_ECO";
  messCreditAppliedInr?: number;
  ordersCount?: number;
}

export interface WaveCartPricingResult {
  mode: "WAVE" | "FALLBACK_ECO";
  foodSubtotalInr: number;
  instamartSubtotalInr: number;
  subtotalInr: number;
  deliveryFeeInr: number;
  packagingFeeInr: number;
  flatCampusFeeInr: number;
  taxBaseInr: number;
  deliveryGstInr: number;
  gigWelfareCessInr: number;
  grossPayableInr: number;
  creditsAppliedInr: number;
  totalPayableInr: number;
  dineCashEarnedInr: number;
  instamartMinCartSatisfied: boolean;
  instamartShortfallInr: number;
  savingsVsEcoInr: number;
}

/**
 * Exact integer-paise Wave checkout calculator.
 * Delivery GST (5%) and Gig Welfare Cess (3%) apply to deliveryFee + flatCampusFee.
 */
export function calculateWaveCartPricing(input: WaveCartPricingInput): WaveCartPricingResult {
  const mode = input.mode ?? "WAVE";
  const foodPaise = Math.max(0, toPaise(input.foodSubtotalInr));
  const instamartPaise = Math.max(0, toPaise(input.instamartSubtotalInr ?? 0));
  const subtotalPaise = foodPaise + instamartPaise;
  const ordersCount = Math.max(1, Math.floor(input.ordersCount ?? 1));

  const deliveryFeePaise =
    mode === "WAVE"
      ? toPaise(PRICING_RULES.WAVE_DELIVERY_FEE_INR)
      : toPaise(PRICING_RULES.FALLBACK_ECO_DELIVERY_FEE_INR);
  const packagingFeePaise =
    mode === "WAVE"
      ? toPaise(PRICING_RULES.WAVE_PACKAGING_FEE_INR)
      : toPaise(PRICING_RULES.FALLBACK_ECO_PACKAGING_FEE_INR);
  const flatCampusFeePaise =
    mode === "WAVE" ? toPaise(PRICING_RULES.FLAT_CAMPUS_FEE_INR) : 0;

  const taxBasePaise = deliveryFeePaise + flatCampusFeePaise;
  const deliveryGstPaise = Math.round(taxBasePaise * PRICING_RULES.DELIVERY_GST_RATE);
  const gigWelfareCessPaise = Math.round(taxBasePaise * PRICING_RULES.GIG_WELFARE_CESS_RATE);

  const grossPayablePaise =
    subtotalPaise +
    deliveryFeePaise +
    packagingFeePaise +
    flatCampusFeePaise +
    deliveryGstPaise +
    gigWelfareCessPaise;

  const requestedCreditPaise = Math.max(0, toPaise(input.messCreditAppliedInr ?? 0));
  const creditsAppliedPaise = Math.min(requestedCreditPaise, grossPayablePaise);
  const totalPayablePaise = Math.max(0, grossPayablePaise - creditsAppliedPaise);

  const dineCashEarnedPaise =
    mode === "WAVE" ? toPaise(PRICING_RULES.DINECASH_EARNED_PER_ORDER_INR) * ordersCount : 0;

  const minCartPaise = toPaise(PRICING_RULES.INSTAMART_MIN_CART_INR);
  const instamartMinCartSatisfied = instamartPaise === 0 || instamartPaise >= minCartPaise;
  const instamartShortfallPaise = instamartMinCartSatisfied ? 0 : minCartPaise - instamartPaise;

  const waveFeeStack =
    toPaise(PRICING_RULES.FLAT_CAMPUS_FEE_INR) +
    Math.round(toPaise(PRICING_RULES.FLAT_CAMPUS_FEE_INR) * PRICING_RULES.DELIVERY_GST_RATE) +
    Math.round(toPaise(PRICING_RULES.FLAT_CAMPUS_FEE_INR) * PRICING_RULES.GIG_WELFARE_CESS_RATE);
  const ecoBase = toPaise(PRICING_RULES.FALLBACK_ECO_DELIVERY_FEE_INR);
  const ecoFeeStack =
    ecoBase +
    toPaise(PRICING_RULES.FALLBACK_ECO_PACKAGING_FEE_INR) +
    Math.round(ecoBase * PRICING_RULES.DELIVERY_GST_RATE) +
    Math.round(ecoBase * PRICING_RULES.GIG_WELFARE_CESS_RATE);

  const savingsVsEcoPaise = mode === "WAVE" ? Math.max(0, ecoFeeStack - waveFeeStack) : 0;

  return {
    mode,
    foodSubtotalInr: fromPaise(foodPaise),
    instamartSubtotalInr: fromPaise(instamartPaise),
    subtotalInr: fromPaise(subtotalPaise),
    deliveryFeeInr: fromPaise(deliveryFeePaise),
    packagingFeeInr: fromPaise(packagingFeePaise),
    flatCampusFeeInr: fromPaise(flatCampusFeePaise),
    taxBaseInr: fromPaise(taxBasePaise),
    deliveryGstInr: fromPaise(deliveryGstPaise),
    gigWelfareCessInr: fromPaise(gigWelfareCessPaise),
    grossPayableInr: fromPaise(grossPayablePaise),
    creditsAppliedInr: fromPaise(creditsAppliedPaise),
    totalPayableInr: fromPaise(totalPayablePaise),
    dineCashEarnedInr: fromPaise(dineCashEarnedPaise),
    instamartMinCartSatisfied,
    instamartShortfallInr: fromPaise(instamartShortfallPaise),
    savingsVsEcoInr: fromPaise(savingsVsEcoPaise),
  };
}

export interface ComparisonBillBreakdown {
  campusPulse: {
    itemSubtotalInr: number;
    deliveryFeeInr: number;
    packagingFeeInr: number;
    flatCampusFeeInr: number;
    deliveryGstInr: number;
    gigWelfareCessInr: number;
    messCreditAppliedInr: number;
    totalInr: number;
    dineCashEarnedInr: number;
    effectiveAfterDineCashInr: number;
  };
  zomatoSolo: {
    itemSubtotalInr: number;
    deliveryFeeInr: number;
    packagingFeeInr: number;
    platformFeeInr: number;
    deliveryGstInr: number;
    gigWelfareCessInr: number;
    totalInr: number;
  };
  savingsInr: number;
  savingsPercent: number;
  grossSavingsInr: number;
  grossSavingsPercent: number;
}

/**
 * Exact checkout benchmark for the /copilot comparison card:
 * Campus Pulse: Rs 195.00 + Rs 0 del + Rs 0 pkg + Rs 5.00 campus fee + Rs 0.25 GST (5% on Rs 5 fee) + Rs 0.15 cess (3% on Rs 5 fee) = Rs 200.40 (+ Rs 10 DineCash)
 * Zomato Solo:  Rs 195.00 + Rs 49.00 del + Rs 15.00 pkg + Rs 4.67 platform fee + Rs 2.45 GST (5%) + Rs 1.47 cess (3%) = Rs 267.59
 * Savings:      Rs 67.19 (-25.1% before DineCash or Mess-Skip credit).
 */
export function calculateCheckoutBenchmark(opts?: {
  applyMessCreditInr?: number;
}): ComparisonBillBreakdown {
  const itemPaise = 19500;
  const campusFeePaise = toPaise(PRICING_RULES.FLAT_CAMPUS_FEE_INR);
  const pulseTaxBasePaise = toPaise(PRICING_RULES.WAVE_DELIVERY_FEE_INR) + campusFeePaise;
  const pulseDelGstPaise = Math.round(pulseTaxBasePaise * PRICING_RULES.DELIVERY_GST_RATE); // 25 -> Rs 0.25
  const pulseCessPaise = Math.round(pulseTaxBasePaise * PRICING_RULES.GIG_WELFARE_CESS_RATE); // 15 -> Rs 0.15
  const pulseGrossPaise = itemPaise + campusFeePaise + pulseDelGstPaise + pulseCessPaise; // 20040 -> Rs 200.40

  const requestedCreditPaise = Math.max(0, toPaise(opts?.applyMessCreditInr ?? 0));
  const appliedCreditPaise = Math.min(requestedCreditPaise, pulseGrossPaise);
  const pulseNetPaise = pulseGrossPaise - appliedCreditPaise;

  const dineCashPaise = toPaise(PRICING_RULES.DINECASH_EARNED_PER_ORDER_INR);
  const effectivePaise = Math.max(0, pulseNetPaise - dineCashPaise);

  const zSoloDelPaise = 4900;
  const zSoloPkgPaise = 1500;
  const zSoloPlatformPaise = 467;
  const zSoloGstPaise = Math.round(zSoloDelPaise * PRICING_RULES.DELIVERY_GST_RATE); // 245
  const zSoloCessPaise = Math.round(zSoloDelPaise * PRICING_RULES.GIG_WELFARE_CESS_RATE); // 147
  const zSoloTotalPaise =
    itemPaise + zSoloDelPaise + zSoloPkgPaise + zSoloPlatformPaise + zSoloGstPaise + zSoloCessPaise; // 26759 -> Rs 267.59

  const grossSavingsPaise = zSoloTotalPaise - pulseGrossPaise;
  const savingsPaise = zSoloTotalPaise - pulseNetPaise;

  return {
    campusPulse: {
      itemSubtotalInr: fromPaise(itemPaise),
      deliveryFeeInr: 0,
      packagingFeeInr: 0,
      flatCampusFeeInr: fromPaise(campusFeePaise),
      deliveryGstInr: fromPaise(pulseDelGstPaise),
      gigWelfareCessInr: fromPaise(pulseCessPaise),
      messCreditAppliedInr: fromPaise(appliedCreditPaise),
      totalInr: fromPaise(pulseNetPaise),
      dineCashEarnedInr: fromPaise(dineCashPaise),
      effectiveAfterDineCashInr: fromPaise(effectivePaise),
    },
    zomatoSolo: {
      itemSubtotalInr: fromPaise(itemPaise),
      deliveryFeeInr: fromPaise(zSoloDelPaise),
      packagingFeeInr: fromPaise(zSoloPkgPaise),
      platformFeeInr: fromPaise(zSoloPlatformPaise),
      deliveryGstInr: fromPaise(zSoloGstPaise),
      gigWelfareCessInr: fromPaise(zSoloCessPaise),
      totalInr: fromPaise(zSoloTotalPaise),
    },
    savingsInr: fromPaise(savingsPaise),
    savingsPercent: Math.round((savingsPaise / zSoloTotalPaise) * 1000) / 10,
    grossSavingsInr: fromPaise(grossSavingsPaise),
    grossSavingsPercent: Math.round((grossSavingsPaise / zSoloTotalPaise) * 1000) / 10,
  };
}

/**
 * Allocate total payable INR across squad members proportionally using integer paise.
 * Guarantees sum(member.shareInr) === totalAmountInr with zero rounding drift.
 */
export function allocateSquadSharesPaise(
  members: Array<{
    userId: string;
    name: string;
    items: string[];
    itemSubtotalInr: number;
    upiStatus: "PENDING" | "PAID";
  }>,
  totalAmountInr: number
): SquadSplitMember[] {
  if (members.length === 0) return [];
  const totalPaise = Math.max(0, toPaise(totalAmountInr));
  const subtotalPaiseList = members.map((m) => Math.max(0, toPaise(m.itemSubtotalInr)));
  const totalSubtotalPaise = subtotalPaiseList.reduce((acc, v) => acc + v, 0);

  let allocated: number[];
  if (totalSubtotalPaise === 0) {
    const base = Math.floor(totalPaise / members.length);
    const rem = totalPaise - base * members.length;
    allocated = members.map((_, idx) => base + (idx < rem ? 1 : 0));
  } else {
    const raw = subtotalPaiseList.map((s) => (s * totalPaise) / totalSubtotalPaise);
    allocated = raw.map((val) => Math.floor(val));
    let remainder = totalPaise - allocated.reduce((acc, v) => acc + v, 0);
    const orderByFrac = raw
      .map((val, idx) => ({ idx, frac: val - Math.floor(val) }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < orderByFrac.length && remainder > 0; i += 1) {
      const target = orderByFrac[i];
      if (target !== undefined) {
        allocated[target.idx] = (allocated[target.idx] ?? 0) + 1;
        remainder -= 1;
      }
    }
  }

  return members.map((member, idx) => ({
    userId: member.userId,
    name: member.name,
    items: member.items,
    shareInr: fromPaise(allocated[idx] ?? 0),
    upiStatus: member.upiStatus,
  }));
}
