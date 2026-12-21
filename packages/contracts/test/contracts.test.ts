import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CAMPUS_PULSE_OPENAPI,
  CAMPUS_SITES,
  CAMPUS_SITE_COORDS,
  INSTAMART_NIGHT_DROP_SKUS,
  MESS_SKIP_RULES,
  MOCK_MESS_SKIP_CREDITS,
  MOCK_SQUAD_SPLITS,
  MOCK_WAVE_ORDERS,
  PRICING_RULES,
  WAVE_PARTNER_RESTAURANTS,
  WAVE_RULES,
  CampusSiteSchema,
  InstamartSkuSchema,
  MessSkipCreditSchema,
  SquadSplitSessionSchema,
  WaveOrderSchema,
  WavePartnerRestaurantSchema,
  calculateWavePricing,
  generateRackCubbyIds,
  haversineDistanceKm,
  resolveMealStartTime,
} from "../src/index.js";

describe("@campus-pulse/contracts", () => {
  it("validates all frozen seed fixtures against Zod schemas", () => {
    assert.ok(CAMPUS_SITES.length >= 2);
    assert.ok(CAMPUS_SITES.some((s) => s.name === "Block B Main Gate"));
    assert.ok(CAMPUS_SITES.some((s) => s.name === "North Campus PG Hub"));

    for (const site of CAMPUS_SITES) {
      CampusSiteSchema.parse(site);
      assert.ok(CAMPUS_SITE_COORDS[site.siteId], `Missing coordinates for ${site.siteId}`);
    }

    for (const wave of MOCK_WAVE_ORDERS) {
      WaveOrderSchema.parse(wave);
    }

    for (const split of MOCK_SQUAD_SPLITS) {
      SquadSplitSessionSchema.parse(split);
    }

    for (const credit of MOCK_MESS_SKIP_CREDITS) {
      MessSkipCreditSchema.parse(credit);
    }

    for (const rest of WAVE_PARTNER_RESTAURANTS) {
      WavePartnerRestaurantSchema.parse(rest);
    }

    for (const sku of INSTAMART_NIGHT_DROP_SKUS) {
      InstamartSkuSchema.parse(sku);
    }
  });

  it("enforces exact frozen pricing and mess-skip constants", () => {
    assert.equal(PRICING_RULES.waveDeliveryFeeInr, 0);
    assert.equal(PRICING_RULES.wavePackagingFeeInr, 0);
    assert.equal(PRICING_RULES.flatCampusFeeInr, 5);
    assert.equal(PRICING_RULES.dineCashEarnedPerOrderInr, 10);
    assert.equal(PRICING_RULES.instamartMinCartInr, 99);
    assert.equal(PRICING_RULES.deliveryGstRate, 0.05);
    assert.equal(PRICING_RULES.gigWelfareCessRate, 0.03);

    assert.equal(WAVE_RULES.minBatch, 3);
    assert.equal(WAVE_RULES.targetBatch, 4.5);
    assert.deepEqual([...WAVE_RULES.waveWindows], ["13:00", "17:30", "20:30", "22:30", "00:00"]);

    assert.equal(MESS_SKIP_RULES.messSavedInr, 65);
    assert.equal(MESS_SKIP_RULES.contractorGainInr, 35);
    assert.equal(MESS_SKIP_RULES.messFundContributionInr, 30);
    assert.equal(MESS_SKIP_RULES.brandCoFundInr, 15);
    assert.equal(MESS_SKIP_RULES.studentCreditInr, 45);
    assert.equal(
      MESS_SKIP_RULES.contractorGainInr + MESS_SKIP_RULES.messFundContributionInr,
      MESS_SKIP_RULES.messSavedInr
    );
    assert.equal(
      MESS_SKIP_RULES.messFundContributionInr + MESS_SKIP_RULES.brandCoFundInr,
      MESS_SKIP_RULES.studentCreditInr
    );
  });

  it("computes wave pricing accurately including GST, Gig Welfare Cess, DineCash, and Instamart min cart", () => {
    const wave = calculateWavePricing({
      foodSubtotalInr: 149,
      instamartSubtotalInr: 99,
      mode: "WAVE",
      applyMessCreditInr: 45,
      ordersCount: 1,
    });
    assert.equal(wave.deliveryFeeInr, 0);
    assert.equal(wave.packagingFeeInr, 0);
    assert.equal(wave.flatCampusFeeInr, 5);
    assert.equal(wave.deliveryGstInr, 0.25);
    assert.equal(wave.gigWelfareCessInr, 0.15);
    assert.equal(wave.dineCashEarnedInr, 10);
    assert.equal(wave.instamartMinCartSatisfied, true);
    assert.equal(wave.totalPayableInr, 208.4); // 248 + 5 + 0.25 + 0.15 - 45

    const underMinInstamart = calculateWavePricing({
      foodSubtotalInr: 99,
      instamartSubtotalInr: 56,
      mode: "WAVE",
    });
    assert.equal(underMinInstamart.instamartMinCartSatisfied, false);
  });

  it("provides adjacent kitchens (<2 km) and far kitchens (>2 km) for clustering tests", () => {
    const eatRight = WAVE_PARTNER_RESTAURANTS.find((r) => r.restaurantId === "REST-EATRIGHT-01")!;
    const store99 = WAVE_PARTNER_RESTAURANTS.find((r) => r.restaurantId === "REST-99STORE-01")!;
    const midnight = WAVE_PARTNER_RESTAURANTS.find((r) => r.restaurantId === "REST-MIDNIGHT-01")!;

    assert.ok(haversineDistanceKm(eatRight.geo, store99.geo) <= 2.0);
    assert.ok(haversineDistanceKm(eatRight.geo, midnight.geo) > 2.0);
  });

  it("generates human-friendly cubby labels including 4B and resolves IST meal times", () => {
    const cubbies = generateRackCubbyIds(24);
    assert.equal(cubbies.length, 24);
    assert.ok(cubbies.includes("1A"));
    assert.ok(cubbies.includes("4B"));
    assert.equal(cubbies[23], "6D");

    const dinner = resolveMealStartTime("DINNER", new Date("2026-12-20T10:00:00.000+05:30"), "2026-12-20");
    assert.equal(dinner.toISOString(), new Date("2026-12-20T20:00:00.000+05:30").toISOString());
  });

  it("exposes OpenAPI 3.1 contract for all Phase 1 routes", () => {
    assert.equal(CAMPUS_PULSE_OPENAPI.openapi, "3.1.0");
    for (const path of [
      "/waves/join",
      "/waves/{siteId}/active",
      "/waves/{waveId}/evaluate",
      "/racks/{rackId}/assign",
      "/racks/{rackId}/unlock",
      "/mess/skip",
      "/mess/credits/{studentId}",
    ]) {
      assert.ok(path in CAMPUS_PULSE_OPENAPI.paths, `Missing OpenAPI path ${path}`);
    }
  });
});
