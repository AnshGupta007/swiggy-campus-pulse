import assert from "node:assert/strict";
import test from "node:test";
import {
  CampusSiteSchema,
  MessSkipCreditSchema,
  PRICING_RULES,
  SquadSplitSessionSchema,
  WaveOrderSchema,
  toPaise,
  fromPaise,
} from "../src/lib/contracts";
import {
  CAMPUS_SITES,
  INITIAL_MESS_SKIP_CREDITS,
  INITIAL_SQUAD_SPLIT,
  INITIAL_WAVE_ORDERS,
} from "../src/lib/fixtures";
import {
  allocateSquadSharesPaise,
  calculateCheckoutBenchmark,
  calculateWaveCartPricing,
} from "../src/lib/pricing";

test("frozen pricing constants match Campus Pulse rules", () => {
  assert.equal(PRICING_RULES.WAVE_DELIVERY_FEE_INR, 0);
  assert.equal(PRICING_RULES.WAVE_PACKAGING_FEE_INR, 0);
  assert.equal(PRICING_RULES.FLAT_CAMPUS_FEE_INR, 5);
  assert.equal(PRICING_RULES.DINECASH_EARNED_PER_ORDER_INR, 10);
  assert.equal(PRICING_RULES.INSTAMART_MIN_CART_INR, 99);
  assert.equal(PRICING_RULES.DELIVERY_GST_RATE, 0.05);
  assert.equal(PRICING_RULES.GIG_WELFARE_CESS_RATE, 0.03);
  assert.equal(PRICING_RULES.MESS_SKIP_SAVED_INR, 65);
  assert.equal(PRICING_RULES.MESS_SKIP_CONTRACTOR_GAIN_INR, 35);
  assert.equal(PRICING_RULES.MESS_SKIP_STUDENT_CREDIT_INR, 45);
});

test("checkout benchmark reconciles exact totals Rs 200.40 vs Rs 267.59 (-25.1%)", () => {
  const base = calculateCheckoutBenchmark();
  assert.equal(base.campusPulse.totalInr, 200.4);
  assert.equal(base.campusPulse.deliveryFeeInr, 0);
  assert.equal(base.campusPulse.packagingFeeInr, 0);
  assert.equal(base.campusPulse.flatCampusFeeInr, 5);
  assert.equal(base.campusPulse.deliveryGstInr, 0.25);
  assert.equal(base.campusPulse.gigWelfareCessInr, 0.15);
  assert.equal(base.campusPulse.dineCashEarnedInr, 10);
  assert.equal(base.zomatoSolo.totalInr, 267.59);
  assert.equal(base.savingsInr, 67.19);
  assert.equal(base.savingsPercent, 25.1);

  const withMessCredit = calculateCheckoutBenchmark({ applyMessCreditInr: 45 });
  assert.equal(withMessCredit.campusPulse.totalInr, 155.4);
  assert.equal(withMessCredit.savingsInr, 112.19);
});

test("Instamart Rs 99 min cart guard blocks partial baskets cleanly", () => {
  const emptyIm = calculateWaveCartPricing({ foodSubtotalInr: 149, instamartSubtotalInr: 0 });
  assert.equal(emptyIm.instamartMinCartSatisfied, true);
  assert.equal(emptyIm.instamartShortfallInr, 0);

  const below = calculateWaveCartPricing({ foodSubtotalInr: 149, instamartSubtotalInr: 56 });
  assert.equal(below.instamartMinCartSatisfied, false);
  assert.equal(below.instamartShortfallInr, 43);

  const exact = calculateWaveCartPricing({ foodSubtotalInr: 0, instamartSubtotalInr: 99 });
  assert.equal(exact.instamartMinCartSatisfied, true);
  assert.equal(exact.instamartShortfallInr, 0);
});

test("squad split allocation balances to exact paisa with zero drift", () => {
  const total = 412.19;
  const allocated = allocateSquadSharesPaise(
    [
      { userId: "U1", name: "Aarav", items: ["Bowl"], itemSubtotalInr: 149, upiStatus: "PAID" },
      { userId: "U2", name: "Priya", items: ["Bowl"], itemSubtotalInr: 169, upiStatus: "PENDING" },
      { userId: "U3", name: "Rohan", items: ["Combo"], itemSubtotalInr: 99, upiStatus: "PENDING" },
    ],
    total
  );
  const sumPaise = allocated.reduce((acc, m) => acc + toPaise(m.shareInr), 0);
  assert.equal(fromPaise(sumPaise), total);
});

test("all seeded fixtures conform to frozen Zod schemas", () => {
  for (const site of CAMPUS_SITES) {
    assert.doesNotThrow(() => CampusSiteSchema.parse(site));
  }
  for (const wave of INITIAL_WAVE_ORDERS) {
    assert.doesNotThrow(() => WaveOrderSchema.parse(wave));
  }
  assert.doesNotThrow(() => SquadSplitSessionSchema.parse(INITIAL_SQUAD_SPLIT));
  const initialSplitSum = INITIAL_SQUAD_SPLIT.members.reduce(
    (acc, m) => acc + toPaise(m.shareInr),
    0
  );
  assert.equal(fromPaise(initialSplitSum), INITIAL_SQUAD_SPLIT.totalAmountInr);

  for (const credit of INITIAL_MESS_SKIP_CREDITS) {
    assert.doesNotThrow(() => MessSkipCreditSchema.parse(credit));
  }
});
