import { z } from "zod";
import { AnalyticsError } from "../errors.js";
import { BASELINE_CRT_SITES, FAIL_DEMO_CRT_SITES } from "../fixtures/crt-sites.js";
import type {
  CrtArmSummary,
  CrtPilotOptions,
  CrtPilotReport,
  CrtPowerSummary,
  CrtSiteMetric,
  CrtStageGateResult,
} from "../types.js";

const DEFAULT_CLUSTER_SIZE = 400;
const DEFAULT_ICC = 0.02;
const DEFAULT_ALPHA = 0.05;
const DEFAULT_SIGMA = 4.1;
const MDE_LIFT_TARGET = 0.2;

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

// ---------------------------------------------------------------------------
// Pure TypeScript Statistical Functions
// ---------------------------------------------------------------------------

const INV_SQRT_2PI = 1 / Math.sqrt(2 * Math.PI);

/**
 * Standard normal CDF Φ(z) using series expansion for |z| <= 4
 * and Laplace continued fraction for |z| > 4 (machine precision ~1e-15).
 */
export function normalCdf(z: number): number {
  if (!Number.isFinite(z)) {
    return z > 0 ? 1 : 0;
  }
  if (z === 0) {
    return 0.5;
  }
  const absZ = Math.abs(z);
  if (absZ > 38) {
    return z > 0 ? 1 : 0;
  }

  const pdf = INV_SQRT_2PI * Math.exp(-0.5 * absZ * absZ);

  if (absZ <= 4) {
    let sum = absZ;
    let term = absZ;
    for (let k = 1; k <= 80; k++) {
      term *= (absZ * absZ) / (2 * k + 1);
      sum += term;
      if (term <= sum * 1e-16) break;
    }
    const cdf = 0.5 + pdf * sum;
    return z >= 0 ? Math.min(1, cdf) : Math.max(0, 1 - cdf);
  }

  // Continued fraction for upper tail: pdf / (z + 1/(z + 2/(z + 3/...)))
  // Evaluated via modified Lentz's method
  const tiny = 1e-300;
  let f = absZ;
  let c = f;
  let d = 0;
  for (let n = 1; n <= 100; n++) {
    d = absZ + n * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = absZ + n / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = c * d;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-15) break;
  }
  const tail = pdf / f;
  return z >= 0 ? Math.min(1, 1 - tail) : Math.max(0, tail);
}

/**
 * Inverse standard normal CDF Φ^(-1)(p) using Peter Acklam's rational
 * approximation followed by 2 Halley refinement steps (precision ~1e-15).
 */
export function inverseNormalCdf(p: number): number {
  if (!(p > 0 && p < 1)) {
    throw AnalyticsError.validation(`Probability p must be in (0, 1), received ${p}.`);
  }

  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.38357751867269e2,
    -3.066479806614716e1,
    2.506628277459239,
  ] as const;
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1,
  ] as const;
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838,
    -2.549732539343734,
    4.374664141464968,
    2.938163982698783,
  ] as const;
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996,
    3.754408661907416,
  ] as const;

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let x: number;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    x =
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    x =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x =
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }

  // Halley refinement to machine precision
  for (let i = 0; i < 2; i++) {
    const err = normalCdf(x) - p;
    const pdf = INV_SQRT_2PI * Math.exp(-0.5 * x * x);
    if (pdf === 0) break;
    const u = err / pdf;
    x -= u / (1 + 0.5 * x * u);
  }

  return x;
}

/**
 * Natural log of Gamma(z) via Lanczos approximation (g = 7, n = 9).
 */
function logGamma(z: number): number {
  const coeffs = [
    0.9999999999998099,
    676.5203681218851,
    -1259.1392167224028,
    771.3234287776531,
    -176.6150291621406,
    12.507343278686905,
    -0.13857109526572012,
    9.984369578019572e-6,
    1.5056327351493116e-7,
  ];

  if (z < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  }

  const shifted = z - 1;
  let x = coeffs[0]!;
  for (let i = 1; i < coeffs.length; i++) {
    x += coeffs[i]! / (shifted + i);
  }
  const t = shifted + 7.5;
  return (
    0.5 * Math.log(2 * Math.PI) +
    (shifted + 0.5) * Math.log(t) -
    t +
    Math.log(x)
  );
}

/**
 * Continued fraction for incomplete beta I_x(a, b) via modified Lentz's method.
 */
function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIter = 200;
  const eps = 3e-14;
  const fpMin = 1e-300;

  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;

  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;

    // Even step
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;

    // Odd step
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;

    if (Math.abs(del - 1) <= eps) {
      break;
    }
  }

  return h;
}

/**
 * Regularized incomplete beta function I_x(a, b).
 */
export function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const bt = Math.exp(
    logGamma(a + b) -
      logGamma(a) -
      logGamma(b) +
      a * Math.log(x) +
      b * Math.log(1 - x)
  );

  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

/**
 * Exact two-sided p-value for Student's t distribution with `df` degrees of freedom.
 */
export function twoSidedStudentTPValue(tStatistic: number, df: number): number {
  if (tStatistic === 0) return 1;
  if (!Number.isFinite(tStatistic)) return 0;
  const x = df / (df + tStatistic * tStatistic);
  const p = regularizedIncompleteBeta(x, df / 2, 0.5);
  return Math.min(1, Math.max(0, p));
}

// ---------------------------------------------------------------------------
// Query Parameter Parsing & Validation
// ---------------------------------------------------------------------------

function extractSingleParam(
  query: URLSearchParams | Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
  if (query instanceof URLSearchParams) {
    const values = query.getAll(key);
    if (values.length === 0) return undefined;
    if (values.length > 1) {
      throw AnalyticsError.validation(
        `Duplicate query parameter "${key}" is not allowed.`
      );
    }
    return values[0];
  }

  const raw = query[key];
  if (raw === undefined) return undefined;
  if (Array.isArray(raw)) {
    if (raw.length === 0) return undefined;
    if (raw.length > 1) {
      throw AnalyticsError.validation(
        `Duplicate query parameter "${key}" is not allowed.`
      );
    }
    return raw[0];
  }
  return raw;
}

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function preprocessOptionalNumber(value: unknown): unknown {
  const normalized = emptyToUndefined(value);
  if (normalized === undefined) return undefined;
  if (typeof normalized === "number") return normalized;
  if (typeof normalized === "string") {
    return Number(normalized);
  }
  return Number.NaN;
}

const CrtOptionsSchema = z.object({
  icc: z.preprocess(
    preprocessOptionalNumber,
    z
      .number({ invalid_type_error: "icc must be a valid finite number." })
      .finite("icc must be a finite number.")
      .min(0, "icc must be >= 0.")
      .refine((v) => v < 1, "icc must be strictly < 1.")
      .optional()
  ),
  clusterSize: z.preprocess(
    preprocessOptionalNumber,
    z
      .number({ invalid_type_error: "clusterSize must be a valid integer." })
      .finite("clusterSize must be a finite integer.")
      .int("clusterSize must be an integer.")
      .min(10, "clusterSize must be >= 10.")
      .optional()
  ),
  alpha: z.preprocess(
    preprocessOptionalNumber,
    z
      .number({ invalid_type_error: "alpha must be a valid finite number." })
      .finite("alpha must be a finite number.")
      .refine((v) => v > 0 && v < 0.5, "alpha must be strictly between 0 and 0.5.")
      .optional()
  ),
  sigma: z.preprocess(
    preprocessOptionalNumber,
    z
      .number({ invalid_type_error: "sigma must be a valid finite number." })
      .finite("sigma must be a finite number.")
      .positive("sigma must be > 0.")
      .optional()
  ),
  scenario: z.preprocess(
    emptyToUndefined,
    z
      .enum(["baseline", "fail-demo"], {
        errorMap: () => ({
          message: 'scenario must be either "baseline" or "fail-demo".',
        }),
      })
      .optional()
  ),
});

export function parseCrtQuery(
  query: URLSearchParams | Record<string, string | string[] | undefined>
): CrtPilotOptions {
  const rawInput = {
    icc: extractSingleParam(query, "icc"),
    clusterSize: extractSingleParam(query, "clusterSize"),
    alpha: extractSingleParam(query, "alpha"),
    sigma: extractSingleParam(query, "sigma"),
    scenario: extractSingleParam(query, "scenario"),
  };

  const parsed = CrtOptionsSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const field = firstIssue?.path.join(".") || "query";
    throw AnalyticsError.validation(
      `Invalid CRT query parameter (${field}): ${firstIssue?.message ?? "validation failed"}`,
      parsed.error.flatten()
    );
  }

  const result: CrtPilotOptions = {};
  if (parsed.data.icc !== undefined) result.icc = parsed.data.icc;
  if (parsed.data.clusterSize !== undefined) result.clusterSize = parsed.data.clusterSize;
  if (parsed.data.alpha !== undefined) result.alpha = parsed.data.alpha;
  if (parsed.data.sigma !== undefined) result.sigma = parsed.data.sigma;
  if (parsed.data.scenario !== undefined) result.scenario = parsed.data.scenario;
  return result;
}

// ---------------------------------------------------------------------------
// Arm Summary & CRT Pilot Evaluator
// ---------------------------------------------------------------------------

function mean(values: number[]): number {
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

function sumOfSquaredDeviations(values: number[], avg: number): number {
  let ss = 0;
  for (const v of values) {
    const diff = v - avg;
    ss += diff * diff;
  }
  return ss;
}

function summarizeArmRaw(sites: CrtSiteMetric[]) {
  return {
    siteCount: sites.length,
    avgBatchSize: mean(sites.map((s) => s.avgBatchSize)),
    avgOrdersPerStudentMonth: mean(sites.map((s) => s.ordersPerStudentMonth)),
    avgRiderPayLiftPct: mean(sites.map((s) => s.riderPayLiftPct)),
    avgShrinkagePct: mean(sites.map((s) => s.shrinkagePct)),
    avgFoodCmPct: mean(sites.map((s) => s.foodCmPct)),
  };
}

function toRoundedArmSummary(raw: ReturnType<typeof summarizeArmRaw>): CrtArmSummary {
  return {
    siteCount: raw.siteCount,
    avgBatchSize: round2(raw.avgBatchSize),
    avgOrdersPerStudentMonth: round2(raw.avgOrdersPerStudentMonth),
    avgRiderPayLiftPct: round2(raw.avgRiderPayLiftPct),
    avgShrinkagePct: round2(raw.avgShrinkagePct),
    avgFoodCmPct: round2(raw.avgFoodCmPct),
  };
}

export function evaluateCrtPilot(
  sites: CrtSiteMetric[],
  options?: CrtPilotOptions & { scenarioLabel?: "baseline" | "fail-demo" | "custom" }
): CrtPilotReport {
  const validatedOpts = CrtOptionsSchema.safeParse({
    icc: options?.icc,
    clusterSize: options?.clusterSize,
    alpha: options?.alpha,
    sigma: options?.sigma,
    scenario: options?.scenario,
  });
  if (!validatedOpts.success) {
    const firstIssue = validatedOpts.error.issues[0];
    throw AnalyticsError.validation(
      `Invalid CRT evaluation options: ${firstIssue?.message ?? "validation failed"}`,
      validatedOpts.error.flatten()
    );
  }

  const icc = validatedOpts.data.icc ?? DEFAULT_ICC;
  const clusterSize = validatedOpts.data.clusterSize ?? DEFAULT_CLUSTER_SIZE;
  const alpha = validatedOpts.data.alpha ?? DEFAULT_ALPHA;
  const sigma = validatedOpts.data.sigma ?? DEFAULT_SIGMA;

  const treatmentSites = sites.filter((s) => s.arm === "TREATMENT");
  const controlSites = sites.filter((s) => s.arm === "CONTROL");

  if (treatmentSites.length < 2 || controlSites.length < 2) {
    throw AnalyticsError.validation(
      `CRT evaluation requires at least 2 TREATMENT and 2 CONTROL sites (received ${treatmentSites.length} treatment, ${controlSites.length} control).`
    );
  }

  const treatmentRaw = summarizeArmRaw(treatmentSites);
  const controlRaw = summarizeArmRaw(controlSites);

  if (!Number.isFinite(controlRaw.avgOrdersPerStudentMonth) || controlRaw.avgOrdersPerStudentMonth <= 0) {
    throw AnalyticsError.validation(
      `Control arm average ordersPerStudentMonth must be > 0 (received ${controlRaw.avgOrdersPerStudentMonth}).`
    );
  }

  // Two-sample two-sided Student's t-test on cluster-level ordersPerStudentMonth
  const nT = treatmentSites.length;
  const nC = controlSites.length;
  const df = nT + nC - 2;
  const tFreqs = treatmentSites.map((s) => s.ordersPerStudentMonth);
  const cFreqs = controlSites.map((s) => s.ordersPerStudentMonth);
  const meanDiff = treatmentRaw.avgOrdersPerStudentMonth - controlRaw.avgOrdersPerStudentMonth;
  const liftPctExact = (meanDiff / controlRaw.avgOrdersPerStudentMonth) * 100;

  const ssT = sumOfSquaredDeviations(tFreqs, treatmentRaw.avgOrdersPerStudentMonth);
  const ssC = sumOfSquaredDeviations(cFreqs, controlRaw.avgOrdersPerStudentMonth);
  const pooledVariance = (ssT + ssC) / df;
  const seObserved = Math.sqrt(pooledVariance * (1 / nT + 1 / nC));

  let tStatistic: number;
  let pValue: number;

  if (seObserved === 0) {
    // Zero-Variance rule: pValue = 0 if meanDiff !== 0, pValue = 1 if meanDiff === 0 (never NaN)
    if (meanDiff === 0) {
      tStatistic = 0;
      pValue = 1;
    } else {
      tStatistic = Math.sign(meanDiff) * 1e9;
      pValue = 0;
    }
  } else {
    tStatistic = meanDiff / seObserved;
    pValue = twoSidedStudentTPValue(tStatistic, df);
  }

  // Cluster-Randomized Power (Hayes & Moulton)
  const clustersPerArm = Math.min(nT, nC);
  const designEffect = 1 + (clusterSize - 1) * icc;
  const totalArmSample = clustersPerArm * clusterSize;
  const effectiveSampleSizePerArm = totalArmSample / designEffect;
  const seDiff = Math.sqrt((2 * sigma * sigma * designEffect) / totalArmSample);
  const deltaMde = MDE_LIFT_TARGET * controlRaw.avgOrdersPerStudentMonth;
  const zAlpha = inverseNormalCdf(1 - alpha / 2);
  const nonCentrality = deltaMde / seDiff;
  const statisticalPower = Math.min(
    1,
    Math.max(0, 1 - normalCdf(zAlpha - nonCentrality) + normalCdf(-zAlpha - nonCentrality))
  );
  const statisticalPowerPct = round2(statisticalPower * 100);

  const power: CrtPowerSummary = {
    clustersPerArm,
    treatmentClusters: nT,
    controlClusters: nC,
    clusterSize,
    totalPanelStudents: (nT + nC) * clusterSize,
    icc,
    alpha,
    sigma,
    designEffect: round4(designEffect),
    effectiveSampleSizePerArm: round2(effectiveSampleSizePerArm),
    seDiff: round4(seDiff),
    deltaMde: round4(deltaMde),
    statisticalPower: round4(statisticalPower),
    statisticalPowerPct,
    meets80PctPower: statisticalPower >= 0.8,
  };

  // 5 Hard Stage-Gates (tiny 1e-9 guard against IEEE-754 mean drift on exact thresholds)
  const GATE_EPS = 1e-9;
  const pLabel = pValue < 0.001 ? "p < 0.001" : `p = ${pValue.toFixed(4)}`;

  const stageGates: CrtStageGateResult[] = [
    {
      gateId: "BATCH_SIZE",
      label: "Avg Wave Batch Size",
      thresholdLabel: "Batch >= 3.8x",
      actualValue: round2(treatmentRaw.avgBatchSize),
      actualLabel: `${round2(treatmentRaw.avgBatchSize).toFixed(2)}x`,
      passed: treatmentRaw.avgBatchSize + GATE_EPS >= 3.8,
      details: `Treatment 10-site mean batch size ${round2(treatmentRaw.avgBatchSize).toFixed(2)}x vs 3.80x floor.`,
    },
    {
      gateId: "FREQUENCY_LIFT",
      label: "Order Frequency Lift",
      thresholdLabel: "Frequency Lift >= +20% (p < 0.05)",
      actualValue: round2(liftPctExact),
      actualLabel: `${liftPctExact >= 0 ? "+" : ""}${round2(liftPctExact).toFixed(2)}% (${pLabel})`,
      passed: liftPctExact + GATE_EPS >= 20 && pValue < 0.05,
      details: `Treatment ${round2(treatmentRaw.avgOrdersPerStudentMonth).toFixed(2)} vs Control ${round2(controlRaw.avgOrdersPerStudentMonth).toFixed(2)} orders/student/mo (t=${round2(tStatistic).toFixed(2)}, df=${df}, ${pLabel}).`,
    },
    {
      gateId: "RIDER_PAY_LIFT",
      label: "Rider Earnings Lift",
      thresholdLabel: "Rider Pay >= +25%",
      actualValue: round2(treatmentRaw.avgRiderPayLiftPct),
      actualLabel: `${treatmentRaw.avgRiderPayLiftPct >= 0 ? "+" : ""}${round2(treatmentRaw.avgRiderPayLiftPct).toFixed(2)}%`,
      passed: treatmentRaw.avgRiderPayLiftPct + GATE_EPS >= 25,
      details: `Treatment rider hourly payout lift ${round2(treatmentRaw.avgRiderPayLiftPct).toFixed(2)}% vs +25.00% floor.`,
    },
    {
      gateId: "SHRINKAGE",
      label: "Rack & Order Shrinkage",
      thresholdLabel: "Shrinkage < 1.2%",
      actualValue: round2(treatmentRaw.avgShrinkagePct),
      actualLabel: `${round2(treatmentRaw.avgShrinkagePct).toFixed(2)}%`,
      passed: treatmentRaw.avgShrinkagePct < 1.2 - GATE_EPS,
      details: `Treatment tamper-sealed rack shrinkage ${round2(treatmentRaw.avgShrinkagePct).toFixed(2)}% vs strict < 1.20% ceiling.`,
    },
    {
      gateId: "FOOD_CM",
      label: "Campus Food CM %",
      thresholdLabel: "Food CM >= +7.5%",
      actualValue: round2(treatmentRaw.avgFoodCmPct),
      actualLabel: `${treatmentRaw.avgFoodCmPct >= 0 ? "+" : ""}${round2(treatmentRaw.avgFoodCmPct).toFixed(2)}%`,
      passed: treatmentRaw.avgFoodCmPct + GATE_EPS >= 7.5,
      details: `Treatment campus food contribution margin ${round2(treatmentRaw.avgFoodCmPct).toFixed(2)}% vs +7.50% floor.`,
    },
  ];

  const scenarioLabel =
    options?.scenarioLabel ?? options?.scenario ?? "custom";

  return {
    scenario: scenarioLabel,
    design: {
      totalSites: nT + nC,
      treatmentSitesCount: nT,
      controlSitesCount: nC,
    },
    power,
    comparison: {
      treatment: toRoundedArmSummary(treatmentRaw),
      control: toRoundedArmSummary(controlRaw),
      frequencyDiff: round2(meanDiff),
      frequencyLiftPct: round2(liftPctExact),
      tStatistic: round4(tStatistic),
      degreesOfFreedom: df,
      pValue,
    },
    stageGates,
    allGatesPassed: stageGates.every((g) => g.passed),
    treatmentSites: treatmentSites.map((s) => ({ ...s })),
    controlSites: controlSites.map((s) => ({ ...s })),
  };
}

export function getCrtPilotReport(options?: CrtPilotOptions): CrtPilotReport {
  const scenario = options?.scenario ?? "baseline";
  const sites =
    scenario === "fail-demo" ? FAIL_DEMO_CRT_SITES : BASELINE_CRT_SITES;
  return evaluateCrtPilot(sites, {
    ...options,
    scenarioLabel: scenario,
  });
}
