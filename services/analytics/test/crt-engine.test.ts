import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AnalyticsError } from "../src/errors.js";
import { BASELINE_CRT_SITES } from "../src/fixtures/crt-sites.js";
import {
  evaluateCrtPilot,
  getCrtPilotReport,
  inverseNormalCdf,
  normalCdf,
  parseCrtQuery,
  twoSidedStudentTPValue,
} from "../src/services/crt-engine.js";
import type { CrtSiteMetric } from "../src/types.js";

function cloneSites(sites: CrtSiteMetric[] = BASELINE_CRT_SITES): CrtSiteMetric[] {
  return sites.map((s) => ({ ...s }));
}

function gateById(report: ReturnType<typeof evaluateCrtPilot>, gateId: string) {
  const gate = report.stageGates.find((g) => g.gateId === gateId);
  assert.ok(gate, `Missing gate ${gateId}`);
  return gate;
}

describe("20-Site CRT Power & Stage-Gate Engine", () => {
  it("computes accurate standard normal CDF, inverse CDF, and Student-t p-values", () => {
    assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-12);
    assert.ok(Math.abs(normalCdf(1.959963984540054) - 0.975) < 1e-8);
    assert.ok(Math.abs(normalCdf(-5) - 2.866515718791933e-7) < 1e-11);

    assert.ok(Math.abs(inverseNormalCdf(0.975) - 1.959963984540054) < 1e-8);
    assert.ok(Math.abs(inverseNormalCdf(0.025) + 1.959963984540054) < 1e-8);
    assert.ok(Math.abs(inverseNormalCdf(0.5)) < 1e-12);

    assert.equal(twoSidedStudentTPValue(0, 18), 1);
    // Known textbook critical value: t_0.975(df=18) ≈ 2.1009
    assert.ok(Math.abs(twoSidedStudentTPValue(2.100922, 18) - 0.05) < 1e-4);
  });

  it("evaluates the 20-site baseline CRT with >80% power at ICC=0.02 and all 5 Stage-Gates passing", () => {
    const report = getCrtPilotReport({ scenario: "baseline" });

    assert.equal(report.scenario, "baseline");
    assert.equal(report.design.totalSites, 20);
    assert.equal(report.design.treatmentSitesCount, 10);
    assert.equal(report.design.controlSitesCount, 10);
    assert.equal(report.treatmentSites.length, 10);
    assert.equal(report.controlSites.length, 10);

    // Power check at ICC = 0.02
    assert.equal(report.power.icc, 0.02);
    assert.ok(report.power.designEffect > 1);
    assert.ok(report.power.statisticalPowerPct > 80, `Expected >80% power, got ${report.power.statisticalPowerPct}%`);
    assert.equal(report.power.meets80PctPower, true);

    // Lift & p-value
    assert.ok(report.comparison.frequencyLiftPct >= 20);
    assert.ok(report.comparison.pValue < 0.05);

    // All 5 Stage-Gates pass
    assert.equal(report.stageGates.length, 5);
    assert.equal(report.allGatesPassed, true);
    for (const gate of report.stageGates) {
      assert.equal(gate.passed, true, `Expected gate ${gate.gateId} to pass`);
    }
  });

  it("drops statistical power below 80% when ICC or cluster noise rises sharply", () => {
    const highIcc = getCrtPilotReport({ icc: 0.15 });
    assert.ok(highIcc.power.statisticalPowerPct < 80);
    assert.equal(highIcc.power.meets80PctPower, false);
  });

  it("flags all 5 hard Stage-Gates as FAIL in the fail-demo scenario", () => {
    const report = getCrtPilotReport({ scenario: "fail-demo" });
    assert.equal(report.scenario, "fail-demo");
    assert.equal(report.allGatesPassed, false);
    assert.equal(report.stageGates.length, 5);
    for (const gate of report.stageGates) {
      assert.equal(gate.passed, false, `Expected gate ${gate.gateId} to fail in fail-demo`);
    }
  });

  it("flags individual PASS and FAIL conditions accurately across every single Stage-Gate", () => {
    // 1. BATCH_SIZE (>= 3.8x)
    const batchFailSites = cloneSites().map((s) =>
      s.arm === "TREATMENT" ? { ...s, avgBatchSize: 3.79 } : s
    );
    const batchFail = evaluateCrtPilot(batchFailSites);
    assert.equal(gateById(batchFail, "BATCH_SIZE").passed, false);
    assert.equal(batchFail.allGatesPassed, false);

    const batchPassSites = cloneSites().map((s) =>
      s.arm === "TREATMENT" ? { ...s, avgBatchSize: 3.8 } : s
    );
    assert.equal(gateById(evaluateCrtPilot(batchPassSites), "BATCH_SIZE").passed, true);

    // 2. FREQUENCY_LIFT (>= +20% AND p < 0.05)
    // Case 2a: lift < 20% even with near-zero variance (p << 0.05)
    const liftLowSites = cloneSites().map((s) =>
      s.arm === "TREATMENT"
        ? { ...s, ordersPerStudentMonth: 5.0 }
        : { ...s, ordersPerStudentMonth: 4.2 }
    );
    const liftLowReport = evaluateCrtPilot(liftLowSites);
    assert.ok(liftLowReport.comparison.pValue < 1e-12);
    assert.ok(liftLowReport.comparison.frequencyLiftPct < 20);
    assert.equal(gateById(liftLowReport, "FREQUENCY_LIFT").passed, false);

    // Exact binary-float zero-variance distinct arms -> literal pValue === 0 (never NaN)
    const exactZeroVarSites = cloneSites().map((s) =>
      s.arm === "TREATMENT"
        ? { ...s, ordersPerStudentMonth: 5 }
        : { ...s, ordersPerStudentMonth: 4 }
    );
    const exactZeroVarReport = evaluateCrtPilot(exactZeroVarSites);
    assert.equal(exactZeroVarReport.comparison.pValue, 0);
    assert.equal(Number.isFinite(exactZeroVarReport.comparison.tStatistic), true);

    // Case 2b: lift >= 20% BUT huge variance so p >= 0.05
    const noisyTreatmentFreqs = [0.5, 11.5, 0.5, 11.5, 0.5, 11.5, 0.5, 11.5, 0.5, 11.5]; // mean 6.0 (+42.9% vs 4.2)
    let tIdx = 0;
    const noisySites = cloneSites().map((s) =>
      s.arm === "TREATMENT"
        ? { ...s, ordersPerStudentMonth: noisyTreatmentFreqs[tIdx++]! }
        : { ...s, ordersPerStudentMonth: 4.2 }
    );
    const noisyReport = evaluateCrtPilot(noisySites);
    assert.ok(noisyReport.comparison.frequencyLiftPct >= 20);
    assert.ok(noisyReport.comparison.pValue >= 0.05);
    assert.equal(gateById(noisyReport, "FREQUENCY_LIFT").passed, false);

    // 3. RIDER_PAY_LIFT (>= +25%)
    const riderFailSites = cloneSites().map((s) =>
      s.arm === "TREATMENT" ? { ...s, riderPayLiftPct: 24.9 } : s
    );
    assert.equal(gateById(evaluateCrtPilot(riderFailSites), "RIDER_PAY_LIFT").passed, false);

    const riderPassSites = cloneSites().map((s) =>
      s.arm === "TREATMENT" ? { ...s, riderPayLiftPct: 25.0 } : s
    );
    assert.equal(gateById(evaluateCrtPilot(riderPassSites), "RIDER_PAY_LIFT").passed, true);

    // 4. SHRINKAGE (strictly < 1.2%)
    const shrinkFailSites = cloneSites().map((s) =>
      s.arm === "TREATMENT" ? { ...s, shrinkagePct: 1.2 } : s
    );
    assert.equal(gateById(evaluateCrtPilot(shrinkFailSites), "SHRINKAGE").passed, false);

    const shrinkPassSites = cloneSites().map((s) =>
      s.arm === "TREATMENT" ? { ...s, shrinkagePct: 1.19 } : s
    );
    assert.equal(gateById(evaluateCrtPilot(shrinkPassSites), "SHRINKAGE").passed, true);

    // 5. FOOD_CM (>= +7.5%)
    const cmFailSites = cloneSites().map((s) =>
      s.arm === "TREATMENT" ? { ...s, foodCmPct: 7.49 } : s
    );
    assert.equal(gateById(evaluateCrtPilot(cmFailSites), "FOOD_CM").passed, false);

    const cmPassSites = cloneSites().map((s) =>
      s.arm === "TREATMENT" ? { ...s, foodCmPct: 7.5 } : s
    );
    assert.equal(gateById(evaluateCrtPilot(cmPassSites), "FOOD_CM").passed, true);
  });

  it("handles zero-variance identical arms without NaN and validates query parameters", () => {
    const identicalSites = cloneSites().map((s) => ({ ...s, ordersPerStudentMonth: 4.5 }));
    const report = evaluateCrtPilot(identicalSites);
    assert.equal(report.comparison.tStatistic, 0);
    assert.equal(report.comparison.pValue, 1);
    assert.equal(Number.isFinite(report.comparison.frequencyLiftPct), true);

    assert.deepEqual(
      parseCrtQuery(new URLSearchParams("icc=0.03&clusterSize=500&alpha=0.05&scenario=fail-demo")),
      { icc: 0.03, clusterSize: 500, alpha: 0.05, scenario: "fail-demo" }
    );

    assert.throws(
      () => parseCrtQuery(new URLSearchParams("icc=1.0")),
      (err: unknown) => err instanceof AnalyticsError && err.statusCode === 400
    );
    assert.throws(
      () => parseCrtQuery(new URLSearchParams("scenario=unknown")),
      (err: unknown) => err instanceof AnalyticsError && err.statusCode === 400
    );
    assert.throws(
      () => parseCrtQuery(new URLSearchParams("clusterSize=5")),
      (err: unknown) => err instanceof AnalyticsError && err.statusCode === 400
    );
    assert.throws(
      () => evaluateCrtPilot(cloneSites().slice(0, 2)),
      (err: unknown) => err instanceof AnalyticsError && err.statusCode === 400
    );
  });
});
