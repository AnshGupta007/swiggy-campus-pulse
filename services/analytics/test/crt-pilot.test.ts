import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AnalyticsError } from "../src/errors.js";
import { BASELINE_CRT_SITES } from "../src/fixtures/crt-sites.js";
import {
  evaluateCrtPilot,
  getCrtPilotReport,
  parseCrtQuery,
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

describe("20-Site CRT Pilot Tracker & Stage-Gate Evaluator", () => {
  it("tracks 10 Treatment vs 10 Control campuses at ICC=0.02 with DEFF=1+(m-1)*ICC and >80% power", () => {
    const report = getCrtPilotReport({ scenario: "baseline" });

    assert.equal(report.scenario, "baseline");
    assert.equal(report.design.totalSites, 20);
    assert.equal(report.design.treatmentSitesCount, 10);
    assert.equal(report.design.controlSitesCount, 10);
    assert.equal(report.treatmentSites.length, 10);
    assert.equal(report.controlSites.length, 10);
    assert.equal(report.treatmentSites.every((s) => s.arm === "TREATMENT"), true);
    assert.equal(report.controlSites.every((s) => s.arm === "CONTROL"), true);

    assert.equal(report.power.icc, 0.02);
    assert.equal(report.power.clusterSize, 400);
    const expectedDeff = 1 + (report.power.clusterSize - 1) * report.power.icc;
    assert.ok(Math.abs(report.power.designEffect - expectedDeff) < 1e-4);
    assert.ok(
      report.power.statisticalPowerPct > 80,
      `Expected >80% power at ICC=0.02, got ${report.power.statisticalPowerPct}%`
    );
    assert.equal(report.power.meets80PctPower, true);

    assert.equal(report.stageGates.length, 5);
    assert.equal(report.allGatesPassed, true);
    for (const gate of report.stageGates) {
      assert.equal(gate.passed, true, `Expected gate ${gate.gateId} to pass`);
    }
  });

  it("drops statistical power below 80% with higher ICC or fewer clusters, and supports icc=0 (DEFF=1)", () => {
    const highIcc = getCrtPilotReport({ icc: 0.05 });
    assert.ok(highIcc.power.statisticalPowerPct < 80);
    assert.equal(highIcc.power.meets80PctPower, false);

    // Fewer clusters (4 Treatment vs 4 Control)
    const t4 = cloneSites().filter((s) => s.arm === "TREATMENT").slice(0, 4);
    const c4 = cloneSites().filter((s) => s.arm === "CONTROL").slice(0, 4);
    const fewerClusters = evaluateCrtPilot([...t4, ...c4]);
    assert.equal(fewerClusters.power.clustersPerArm, 4);
    assert.ok(fewerClusters.power.statisticalPowerPct < 80);
    assert.equal(fewerClusters.power.meets80PctPower, false);

    // icc = 0 => DEFF = 1 cleanly
    const zeroIcc = getCrtPilotReport({ icc: 0 });
    assert.equal(zeroIcc.power.icc, 0);
    assert.equal(zeroIcc.power.designEffect, 1);
    assert.equal(
      zeroIcc.power.effectiveSampleSizePerArm,
      zeroIcc.power.clustersPerArm * zeroIcc.power.clusterSize
    );
    assert.ok(zeroIcc.power.statisticalPowerPct > 99);
  });

  it("computes pValue properly when SE === 0 (0 when meanDiff !== 0, 1 when meanDiff === 0) without NaN", () => {
    // SE === 0, meanDiff !== 0 -> pValue === 0
    const distinctZeroVar = cloneSites().map((s) =>
      s.arm === "TREATMENT"
        ? { ...s, ordersPerStudentMonth: 5 }
        : { ...s, ordersPerStudentMonth: 4 }
    );
    const distinctReport = evaluateCrtPilot(distinctZeroVar);
    assert.equal(distinctReport.comparison.pValue, 0);
    assert.equal(Number.isFinite(distinctReport.comparison.tStatistic), true);
    assert.equal(Number.isNaN(distinctReport.comparison.pValue), false);

    // SE === 0, meanDiff === 0 -> pValue === 1
    const identicalZeroVar = cloneSites().map((s) => ({
      ...s,
      ordersPerStudentMonth: 4.5,
    }));
    const identicalReport = evaluateCrtPilot(identicalZeroVar);
    assert.equal(identicalReport.comparison.tStatistic, 0);
    assert.equal(identicalReport.comparison.pValue, 1);
    assert.equal(Number.isFinite(identicalReport.comparison.frequencyLiftPct), true);
  });

  it("enforces guardrails (K_T < 2 || K_C < 2, controlAvgFreq <= 0) with 400 VALIDATION_ERROR", () => {
    const tSites = cloneSites().filter((s) => s.arm === "TREATMENT");
    const cSites = cloneSites().filter((s) => s.arm === "CONTROL");

    // K_T < 2
    assert.throws(
      () => evaluateCrtPilot([tSites[0]!, ...cSites]),
      (err: unknown) =>
        err instanceof AnalyticsError &&
        err.statusCode === 400 &&
        err.code === "VALIDATION_ERROR"
    );

    // K_C < 2
    assert.throws(
      () => evaluateCrtPilot([...tSites, cSites[0]!]),
      (err: unknown) =>
        err instanceof AnalyticsError &&
        err.statusCode === 400 &&
        err.code === "VALIDATION_ERROR"
    );

    // controlAvgFreq === 0
    const zeroControlSites = cloneSites().map((s) =>
      s.arm === "CONTROL" ? { ...s, ordersPerStudentMonth: 0 } : s
    );
    assert.throws(
      () => evaluateCrtPilot(zeroControlSites),
      (err: unknown) =>
        err instanceof AnalyticsError &&
        err.statusCode === 400 &&
        err.code === "VALIDATION_ERROR"
    );

    // controlAvgFreq < 0
    const negControlSites = cloneSites().map((s) =>
      s.arm === "CONTROL" ? { ...s, ordersPerStudentMonth: -1 } : s
    );
    assert.throws(
      () => evaluateCrtPilot(negControlSites),
      (err: unknown) =>
        err instanceof AnalyticsError &&
        err.statusCode === 400 &&
        err.code === "VALIDATION_ERROR"
    );
  });

  it("independently evaluates PASS and FAIL across every single one of the 5 hard Stage-Gates", () => {
    // 1. BATCH_SIZE (>= 3.8x)
    const batchPass = evaluateCrtPilot(
      cloneSites().map((s) => (s.arm === "TREATMENT" ? { ...s, avgBatchSize: 3.8 } : s))
    );
    assert.equal(gateById(batchPass, "BATCH_SIZE").passed, true);
    assert.equal(batchPass.allGatesPassed, true);

    const batchFail = evaluateCrtPilot(
      cloneSites().map((s) => (s.arm === "TREATMENT" ? { ...s, avgBatchSize: 3.79 } : s))
    );
    assert.equal(gateById(batchFail, "BATCH_SIZE").passed, false);
    assert.equal(batchFail.allGatesPassed, false);
    assert.equal(
      batchFail.stageGates.filter((g) => g.gateId !== "BATCH_SIZE").every((g) => g.passed),
      true
    );

    // 2. FREQUENCY_LIFT (>= +20% AND p < 0.05)
    // 2a: lift >= 20% AND p < 0.05 -> PASS (baseline)
    const freqPass = evaluateCrtPilot(cloneSites());
    assert.equal(gateById(freqPass, "FREQUENCY_LIFT").passed, true);

    // 2b: lift < 20% even with p < 0.05 -> FAIL
    const liftLowSites = cloneSites().map((s) =>
      s.arm === "TREATMENT"
        ? { ...s, ordersPerStudentMonth: 5 }
        : { ...s, ordersPerStudentMonth: 4.2 }
    );
    const liftLow = evaluateCrtPilot(liftLowSites);
    assert.ok(liftLow.comparison.frequencyLiftPct < 20);
    assert.ok(liftLow.comparison.pValue < 0.05);
    assert.equal(gateById(liftLow, "FREQUENCY_LIFT").passed, false);
    assert.equal(liftLow.allGatesPassed, false);

    // 2c: lift >= 20% BUT p >= 0.05 (high variance) -> FAIL
    const noisyFreqs = [0.5, 11.5, 0.5, 11.5, 0.5, 11.5, 0.5, 11.5, 0.5, 11.5];
    let idx = 0;
    const noisySites = cloneSites().map((s) =>
      s.arm === "TREATMENT"
        ? { ...s, ordersPerStudentMonth: noisyFreqs[idx++]! }
        : { ...s, ordersPerStudentMonth: 4.2 }
    );
    const noisyReport = evaluateCrtPilot(noisySites);
    assert.ok(noisyReport.comparison.frequencyLiftPct >= 20);
    assert.ok(noisyReport.comparison.pValue >= 0.05);
    assert.equal(gateById(noisyReport, "FREQUENCY_LIFT").passed, false);
    assert.equal(noisyReport.allGatesPassed, false);

    // 3. RIDER_PAY_LIFT (>= +25%)
    const riderPass = evaluateCrtPilot(
      cloneSites().map((s) => (s.arm === "TREATMENT" ? { ...s, riderPayLiftPct: 25.0 } : s))
    );
    assert.equal(gateById(riderPass, "RIDER_PAY_LIFT").passed, true);
    assert.equal(riderPass.allGatesPassed, true);

    const riderFail = evaluateCrtPilot(
      cloneSites().map((s) => (s.arm === "TREATMENT" ? { ...s, riderPayLiftPct: 24.9 } : s))
    );
    assert.equal(gateById(riderFail, "RIDER_PAY_LIFT").passed, false);
    assert.equal(riderFail.allGatesPassed, false);
    assert.equal(
      riderFail.stageGates.filter((g) => g.gateId !== "RIDER_PAY_LIFT").every((g) => g.passed),
      true
    );

    // 4. SHRINKAGE (strictly < 1.2%, including boundary 1.2% failing)
    const shrinkPass = evaluateCrtPilot(
      cloneSites().map((s) => (s.arm === "TREATMENT" ? { ...s, shrinkagePct: 1.19 } : s))
    );
    assert.equal(gateById(shrinkPass, "SHRINKAGE").passed, true);
    assert.equal(shrinkPass.allGatesPassed, true);

    const shrinkBoundaryFail = evaluateCrtPilot(
      cloneSites().map((s) => (s.arm === "TREATMENT" ? { ...s, shrinkagePct: 1.2 } : s))
    );
    assert.equal(gateById(shrinkBoundaryFail, "SHRINKAGE").passed, false);
    assert.equal(shrinkBoundaryFail.allGatesPassed, false);

    // 5. FOOD_CM (>= +7.5%)
    const cmPass = evaluateCrtPilot(
      cloneSites().map((s) => (s.arm === "TREATMENT" ? { ...s, foodCmPct: 7.5 } : s))
    );
    assert.equal(gateById(cmPass, "FOOD_CM").passed, true);
    assert.equal(cmPass.allGatesPassed, true);

    const cmFail = evaluateCrtPilot(
      cloneSites().map((s) => (s.arm === "TREATMENT" ? { ...s, foodCmPct: 7.49 } : s))
    );
    assert.equal(gateById(cmFail, "FOOD_CM").passed, false);
    assert.equal(cmFail.allGatesPassed, false);
    assert.equal(
      cmFail.stageGates.filter((g) => g.gateId !== "FOOD_CM").every((g) => g.passed),
      true
    );
  });

  it("supports fail-demo scenario, empty query defaults, and rejects invalid scenario with 400 VALIDATION_ERROR", () => {
    const failDemo = getCrtPilotReport({ scenario: "fail-demo" });
    assert.equal(failDemo.scenario, "fail-demo");
    assert.equal(failDemo.allGatesPassed, false);
    assert.equal(failDemo.stageGates.length, 5);
    assert.equal(failDemo.stageGates.every((g) => !g.passed), true);

    // Empty query params default cleanly
    assert.deepEqual(parseCrtQuery(new URLSearchParams("icc=&scenario=")), {});
    assert.deepEqual(parseCrtQuery(new URLSearchParams("icc=0&scenario=baseline")), {
      icc: 0,
      scenario: "baseline",
    });

    const invalidQueries = [
      "scenario=invalid",
      "icc=1",
      "icc=-0.01",
      "clusterSize=9",
      "alpha=0",
      "alpha=0.5",
      "sigma=0",
    ];
    for (const qs of invalidQueries) {
      assert.throws(
        () => parseCrtQuery(new URLSearchParams(qs)),
        (err: unknown) =>
          err instanceof AnalyticsError &&
          err.statusCode === 400 &&
          err.code === "VALIDATION_ERROR",
        `Expected 400 VALIDATION_ERROR for "${qs}"`
      );
    }
  });
});
