import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRICING_RULES, WAVE_RULES } from "@campus-pulse/contracts";
import { AnalyticsError } from "../src/errors.js";
import {
  computeSensitivityReport,
  computeUnitEconomicsReport,
  DEFAULT_SENSITIVITY_INPUTS,
  parseSensitivityQuery,
} from "../src/services/cfo-engine.js";

function assertWithinRelativeTolerance(
  actual: number,
  expected: number,
  maxRelPct: number,
  label: string
): void {
  const relPct = (Math.abs(actual - expected) / Math.abs(expected)) * 100;
  assert.ok(
    relPct <= maxRelPct,
    `${label}: expected ${expected} ± ${maxRelPct}%, got ${actual} (rel diff ${relPct.toFixed(4)}%)`
  );
}

function assertWithinPctPoints(
  actual: number,
  expected: number,
  maxDiff: number,
  label: string
): void {
  const diff = Math.abs(actual - expected);
  assert.ok(
    diff <= maxDiff,
    `${label}: expected ${expected} ± ${maxDiff} pp, got ${actual} (diff ${diff.toFixed(4)} pp)`
  );
}

function round2(value: number): number {
  return Math.round((value + Math.sign(value) * 1e-12) * 100) / 100;
}

describe("CFO Unit-Economics & Sensitivity Engine", () => {
  it("matches calibrated per-order CM benchmarks across all 5 channels within +/- 0.5%", () => {
    const report = computeUnitEconomicsReport();
    assert.equal(report.channels.length, 5);
    assert.deepEqual(report.pricingRules, PRICING_RULES);

    const byId = new Map(report.channels.map((ch) => [ch.channelId, ch]));
    const core = byId.get("swiggy-core")!;
    const oneLite = byId.get("one-lite-solo")!;
    const toing = byId.get("toing")!;
    const rapido = byId.get("rapido-ownly")!;
    const wave = byId.get("campus-wave")!;

    assert.ok(core && oneLite && toing && rapido && wave);

    // Calibrated CM % benchmarks across all 5 channels
    assertWithinPctPoints(core.cmPct, 7.7, 0.5, "Swiggy Core CM %");
    assertWithinRelativeTolerance(core.cmPct, 7.7, 0.5, "Swiggy Core CM % rel");

    assertWithinPctPoints(oneLite.cmPct, -11.7, 0.5, "One Lite Solo CM %");
    assertWithinRelativeTolerance(oneLite.cmPct, -11.7, 0.5, "One Lite Solo CM % rel");

    assertWithinPctPoints(toing.cmPct, 0.1, 0.5, "Toing CM %");
    assertWithinRelativeTolerance(toing.cmPct, 0.1, 0.5, "Toing CM % rel");

    // Campus Wave CM % (+9.2%) and CM INR (+Rs 19.4/order)
    assertWithinPctPoints(wave.cmPct, 9.2, 0.5, "Campus Wave CM %");
    assertWithinRelativeTolerance(wave.cmPct, 9.2, 0.5, "Campus Wave CM % rel");
    assertWithinRelativeTolerance(wave.cmInr, 19.4, 0.5, "Campus Wave CM INR");

    // Rapido Ownly must be explicitly tagged as a documented team benchmark
    assert.equal(rapido.isTeamBenchmark, true);
    assert.ok(rapido.assumptionsNote && rapido.assumptionsNote.length > 20);
    assert.equal(Number.isFinite(rapido.cmInr), true);
    assert.equal(Number.isFinite(rapido.cmPct), true);

    // Explicit application of 5% Delivery GST and 3% Gig Welfare Cess across all channels
    assert.equal(PRICING_RULES.deliveryGstRate, 0.05);
    assert.equal(PRICING_RULES.gigWelfareCessRate, 0.03);
    for (const ch of report.channels) {
      assert.equal(ch.deliveryGstRate, PRICING_RULES.deliveryGstRate);
      assert.equal(ch.gigWelfareCessRate, PRICING_RULES.gigWelfareCessRate);
      assert.equal(
        ch.taxBaseInr,
        round2(ch.custDeliveryFeeInr + ch.custPlatformFeeInr)
      );
      assert.equal(
        ch.deliveryGstCollectedInr,
        round2(ch.taxBaseInr * PRICING_RULES.deliveryGstRate)
      );
      assert.equal(
        ch.gigCessCollectedInr,
        round2(ch.taxBaseInr * PRICING_RULES.gigWelfareCessRate)
      );
      assert.equal(
        ch.gigWelfareCessCostInr,
        round2(ch.riderCostPerOrderInr * PRICING_RULES.gigWelfareCessRate)
      );
      assert.equal(
        ch.deliveryGstSubsidyInr,
        round2(
          Math.max(0, ch.riderCostPerOrderInr - ch.custDeliveryFeeInr) *
            PRICING_RULES.deliveryGstRate
        )
      );
      assert.equal(ch.cmInr, round2(ch.totalRevenueInr - ch.totalCostInr));
    }

    // Verify frozen Campus Wave pricing rules from @campus-pulse/contracts
    assert.equal(PRICING_RULES.waveDeliveryFeeInr, 0);
    assert.equal(PRICING_RULES.wavePackagingFeeInr, 0);
    assert.equal(PRICING_RULES.flatCampusFeeInr, 5);
    assert.equal(PRICING_RULES.dineCashEarnedPerOrderInr, 10);
    assert.equal(PRICING_RULES.instamartMinCartInr, 99);

    assert.equal(wave.custDeliveryFeeInr, PRICING_RULES.waveDeliveryFeeInr);
    assert.equal(wave.custPackagingFeeInr, PRICING_RULES.wavePackagingFeeInr);
    assert.equal(wave.custPlatformFeeInr, PRICING_RULES.flatCampusFeeInr);
    assert.equal(wave.batchSize, WAVE_RULES.targetBatch);
    assert.ok(wave.assumptionsNote?.includes(`Rs ${PRICING_RULES.dineCashEarnedPerOrderInr}`));
    assert.ok(wave.assumptionsNote?.includes(`Rs ${PRICING_RULES.instamartMinCartInr}`));
  });

  it("matches calibrated 3-Year Net GOV, Adjusted EBITDA, margin, and DeskEats LTV within +/- 0.5%", () => {
    const report = computeUnitEconomicsReport();
    const { threeYearModel, deskEatsLtv } = report;

    assert.equal(threeYearModel.assumptions.activeAcademicMonths, 10);
    assert.equal(threeYearModel.assumptions.cannibalizationHaircut, 0.25);
    assert.equal(threeYearModel.years.length, 3);

    for (const row of threeYearModel.years) {
      assert.equal(row.activeAcademicMonths, 10);
      assert.equal(row.cannibalizationHaircut, 0.25);
      const expectedGross =
        (row.activeStudents * row.ordersPerStudentMonth * 10 * row.campusWaveAovInr) / 1e7;
      assert.equal(row.grossGovCr, round2(expectedGross));
      assert.equal(row.netGovCr, round2(expectedGross * 0.75));
      assert.equal(
        row.adjustedEbitdaCr,
        round2(row.contributionProfitCr - row.fixedAndRackOpexCr)
      );
    }

    const yr3 = threeYearModel.years[2]!;
    assert.equal(yr3.year, 3);
    assertWithinRelativeTolerance(yr3.netGovCr, 4715.6, 0.5, "Yr 3 Net GOV (Cr)");
    assertWithinRelativeTolerance(yr3.adjustedEbitdaCr, 242.9, 0.5, "Yr 3 Adjusted EBITDA (Cr)");
    assertWithinPctPoints(yr3.ebitdaMarginPct, 5.2, 0.5, "Yr 3 EBITDA Margin %");

    // Check internal consistency of cumulative totals
    const sumNet = round2(threeYearModel.years.reduce((s, y) => s + y.netGovCr, 0));
    const sumEbitda = round2(threeYearModel.years.reduce((s, y) => s + y.adjustedEbitdaCr, 0));
    assert.equal(threeYearModel.cumulative.netGovCr, sumNet);
    assert.equal(threeYearModel.cumulative.adjustedEbitdaCr, sumEbitda);

    // DeskEats Graduation LTV
    assertWithinRelativeTolerance(
      deskEatsLtv.deskEatsAnnualCoreFoodGovCr,
      1006,
      0.5,
      "DeskEats Graduation LTV (Cr/yr)"
    );
  });

  it("computes zero deltas at baseline and responds across all 8 sensitivity overrides", () => {
    const baselineReport = computeSensitivityReport();
    assert.deepEqual(baselineReport.inputs, DEFAULT_SENSITIVITY_INPUTS);
    assert.equal(baselineReport.deltas.campusWaveCmInr, 0);
    assert.equal(baselineReport.deltas.campusWaveCmPctPoints, 0);
    assert.equal(baselineReport.deltas.year3NetGovCr, 0);
    assert.equal(baselineReport.deltas.year3AdjustedEbitdaCr, 0);
    assert.equal(baselineReport.deltas.deskEatsAnnualCoreFoodGovCr, 0);

    const overrideCases = [
      {
        name: "higher aovInr increases CM INR and Yr 3 Net GOV",
        overrides: { aovInr: 250 },
        check: (r: ReturnType<typeof computeSensitivityReport>) => {
          assert.ok(r.scenario.campusWave.cmInr > baselineReport.baseline.campusWave.cmInr);
          assert.ok(r.scenario.year3NetGovCr > baselineReport.baseline.year3NetGovCr);
        },
      },
      {
        name: "higher batchSize improves CM & Yr 3 EBITDA",
        overrides: { batchSize: 5.5 },
        check: (r: ReturnType<typeof computeSensitivityReport>) => {
          assert.ok(r.scenario.campusWave.cmInr > baselineReport.baseline.campusWave.cmInr);
          assert.ok(r.scenario.year3AdjustedEbitdaCr > baselineReport.baseline.year3AdjustedEbitdaCr);
        },
      },
      {
        name: "higher cannibalizationHaircut lowers Net GOV & EBITDA",
        overrides: { cannibalizationHaircut: 0.4 },
        check: (r: ReturnType<typeof computeSensitivityReport>) => {
          assert.ok(r.scenario.year3NetGovCr < baselineReport.baseline.year3NetGovCr);
          assert.ok(r.deltas.year3NetGovCr < 0);
        },
      },
      {
        name: "higher activeMonths increases Yr 3 Net GOV & EBITDA",
        overrides: { activeMonths: 11 },
        check: (r: ReturnType<typeof computeSensitivityReport>) => {
          assert.ok(r.scenario.year3NetGovCr > baselineReport.baseline.year3NetGovCr);
          assert.ok(r.scenario.year3AdjustedEbitdaCr > baselineReport.baseline.year3AdjustedEbitdaCr);
        },
      },
      {
        name: "higher flatCampusFeeInr increases Campus Wave CM",
        overrides: { flatCampusFeeInr: 10 },
        check: (r: ReturnType<typeof computeSensitivityReport>) => {
          assert.equal(r.scenario.campusWave.custPlatformFeeInr, 10);
          assert.equal(r.deltas.campusWaveCmInr, 5);
        },
      },
      {
        name: "higher deliveryGstRate & gigWelfareCessRate lower CM",
        overrides: { deliveryGstRate: 0.12, gigWelfareCessRate: 0.05 },
        check: (r: ReturnType<typeof computeSensitivityReport>) => {
          assert.ok(r.scenario.campusWave.cmInr < baselineReport.baseline.campusWave.cmInr);
        },
      },
      {
        name: "higher deskEatsRetentionRate scales graduation LTV linearly",
        overrides: { deskEatsRetentionRate: 0.6 },
        check: (r: ReturnType<typeof computeSensitivityReport>) => {
          assert.ok(
            r.scenario.deskEatsLtv.deskEatsAnnualCoreFoodGovCr >
              baselineReport.baseline.deskEatsLtv.deskEatsAnnualCoreFoodGovCr
          );
        },
      },
    ];

    for (const tc of overrideCases) {
      const report = computeSensitivityReport(tc.overrides);
      tc.check(report);
    }

    // Sensitivity matrix axes populated
    assert.deepEqual(
      baselineReport.sensitivityMatrix.batchSize.map((p) => p.parameterValue),
      [3.0, 3.8, 4.5, 5.0]
    );
    assert.deepEqual(
      baselineReport.sensitivityMatrix.aovInr.map((p) => p.parameterValue),
      [160, 185, 211, 240]
    );
    assert.deepEqual(
      baselineReport.sensitivityMatrix.cannibalizationHaircut.map((p) => p.parameterValue),
      [0.15, 0.25, 0.35]
    );
    assert.deepEqual(
      baselineReport.sensitivityMatrix.activeMonths.map((p) => p.parameterValue),
      [8, 10, 11]
    );
  });

  it("applies defaults on empty query params and returns 400 VALIDATION_ERROR on invalid inputs", () => {
    const parsed = parseSensitivityQuery(
      new URLSearchParams(
        "aovInr=240&batchSize=5.0&cannibalizationHaircut=&activeMonths=11&flatCampusFeeInr=%20"
      )
    );
    assert.deepEqual(parsed, {
      aovInr: 240,
      batchSize: 5.0,
      activeMonths: 11,
    });
    assert.equal("cannibalizationHaircut" in parsed, false);
    assert.equal("flatCampusFeeInr" in parsed, false);

    // Ensure empty ?cannibalizationHaircut= preserves default 0.25 (never coerced to 0)
    const withEmptyHaircut = computeSensitivityReport(
      parseSensitivityQuery(new URLSearchParams("cannibalizationHaircut="))
    );
    assert.equal(withEmptyHaircut.inputs.cannibalizationHaircut, 0.25);
    assert.equal(withEmptyHaircut.deltas.year3NetGovCr, 0);

    const invalidQueries = [
      "batchSize=abc",
      "batchSize=NaN",
      "batchSize=Infinity",
      "aovInr=79",
      "aovInr=1001",
      "batchSize=0.5",
      "batchSize=10.5",
      "cannibalizationHaircut=-0.01",
      "cannibalizationHaircut=0.81",
      "activeMonths=0",
      "activeMonths=13",
      "flatCampusFeeInr=-1",
      "flatCampusFeeInr=31",
      "deliveryGstRate=0.29",
      "gigWelfareCessRate=0.21",
      "deskEatsRetentionRate=1.1",
      "aovInr=200&aovInr=220",
    ];

    for (const qs of invalidQueries) {
      assert.throws(
        () => parseSensitivityQuery(new URLSearchParams(qs)),
        (err: unknown) =>
          err instanceof AnalyticsError &&
          err.statusCode === 400 &&
          err.code === "VALIDATION_ERROR",
        `Expected 400 VALIDATION_ERROR for "${qs}"`
      );
    }

    assert.throws(
      () => computeSensitivityReport({ cannibalizationHaircut: 0.95 }),
      (err: unknown) =>
        err instanceof AnalyticsError &&
        err.statusCode === 400 &&
        err.code === "VALIDATION_ERROR"
    );
  });
});
