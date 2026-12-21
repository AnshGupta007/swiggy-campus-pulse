import { PRICING_RULES, WAVE_RULES } from "@campus-pulse/contracts";
import { z } from "zod";
import { AnalyticsError } from "../errors.js";
import type {
  CfoChannelId,
  ChannelUnitEconomics,
  DeskEatsLtvReport,
  SensitivityDeltas,
  SensitivityInputs,
  SensitivityReport,
  SensitivityScenarioSnapshot,
  SensitivitySweepPoint,
  ThreeYearModelSummary,
  ThreeYearProjectionRow,
  UnitEconomicsReport,
} from "../types.js";

// ---------------------------------------------------------------------------
// Numeric Rounding & Calibration Constants
// ---------------------------------------------------------------------------

function round2(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const rounded = Math.round((value + Math.sign(value) * 1e-12) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

interface ChannelInputSpec {
  channelId: CfoChannelId;
  channelName: string;
  isTeamBenchmark: boolean;
  assumptionsNote?: string;
  aovInr: number;
  batchSize: number;
  commissionPct: number;
  custDeliveryFeeInr: number;
  custPlatformFeeInr: number;
  custPackagingFeeInr: number;
  adAndCoFundRevInr: number;
  riderTripPayoutInr: number;
  packagingAndRackCostInr: number;
  pgPct: number;
  shrinkagePct: number;
  promoAndLoyaltyCostInr: number;
}

const CHANNEL_SPECS: readonly ChannelInputSpec[] = [
  {
    channelId: "swiggy-core",
    channelName: "Swiggy Core",
    isTeamBenchmark: false,
    aovInr: 450,
    batchSize: 1.35,
    commissionPct: 0.21,
    custDeliveryFeeInr: PRICING_RULES.fallbackEcoDeliveryFeeInr,
    custPlatformFeeInr: 6,
    custPackagingFeeInr: 10,
    adAndCoFundRevInr: 8.5,
    riderTripPayoutInr: 58.05,
    packagingAndRackCostInr: 10.0,
    pgPct: 0.015,
    shrinkagePct: 0.015,
    promoAndLoyaltyCostInr: 44.86,
  },
  {
    channelId: "one-lite-solo",
    channelName: "One Lite Solo",
    isTeamBenchmark: false,
    aovInr: 170,
    batchSize: 1.0,
    commissionPct: 0.18,
    custDeliveryFeeInr: 0,
    custPlatformFeeInr: 5,
    custPackagingFeeInr: 5,
    adAndCoFundRevInr: 1.5,
    riderTripPayoutInr: 44.0,
    packagingAndRackCostInr: 5.0,
    pgPct: 0.015,
    shrinkagePct: 0.018,
    promoAndLoyaltyCostInr: 3.86,
  },
  {
    channelId: "toing",
    channelName: "Toing",
    isTeamBenchmark: false,
    aovInr: 150,
    batchSize: 1.6,
    commissionPct: 0.14,
    custDeliveryFeeInr: 15,
    custPlatformFeeInr: 5,
    custPackagingFeeInr: 0,
    adAndCoFundRevInr: 2.0,
    riderTripPayoutInr: 41.6,
    packagingAndRackCostInr: 4.0,
    pgPct: 0.012,
    shrinkagePct: 0.015,
    promoAndLoyaltyCostInr: 7.47,
  },
  {
    channelId: "rapido-ownly",
    channelName: "Rapido Ownly",
    isTeamBenchmark: true,
    assumptionsNote:
      "Documented team benchmark: low-commission (4.0%) challenger model, Rs 185 AOV, Rs 25 customer delivery + Rs 3 platform fee, 1.15x batching, Rs 36.80 rider trip payout (Rs 32.00/order), Rs 1.00 ad/co-fund, 1.2% PG, 1.5% shrinkage, Rs 2.00 promo -> -2.11% CM (-Rs 3.91/order).",
    aovInr: 185,
    batchSize: 1.15,
    commissionPct: 0.04,
    custDeliveryFeeInr: 25,
    custPlatformFeeInr: 3,
    custPackagingFeeInr: 0,
    adAndCoFundRevInr: 1.0,
    riderTripPayoutInr: 36.8,
    packagingAndRackCostInr: 0.0,
    pgPct: 0.012,
    shrinkagePct: 0.015,
    promoAndLoyaltyCostInr: 2.0,
  },
  {
    channelId: "campus-wave",
    channelName: "Campus Wave",
    isTeamBenchmark: false,
    assumptionsNote: `Campus Wave contract pricing: Rs ${PRICING_RULES.waveDeliveryFeeInr} delivery, Rs ${PRICING_RULES.wavePackagingFeeInr} packaging, Rs ${PRICING_RULES.flatCampusFeeInr} flat campus fee, ${WAVE_RULES.targetBatch}x target batch, Rs ${PRICING_RULES.dineCashEarnedPerOrderInr} DineCash face value modeled at Rs 2.47 net Swiggy accrual after partner co-funding & breakage; Instamart min cart Rs ${PRICING_RULES.instamartMinCartInr}.`,
    aovInr: 211,
    batchSize: WAVE_RULES.targetBatch,
    commissionPct: 0.16,
    custDeliveryFeeInr: PRICING_RULES.waveDeliveryFeeInr,
    custPlatformFeeInr: PRICING_RULES.flatCampusFeeInr,
    custPackagingFeeInr: PRICING_RULES.wavePackagingFeeInr,
    adAndCoFundRevInr: 6.0,
    riderTripPayoutInr: 67.5,
    packagingAndRackCostInr: 2.25,
    pgPct: 0.011,
    shrinkagePct: 0.01,
    promoAndLoyaltyCostInr: 2.47,
  },
];

const CAMPUS_WAVE_SPEC: ChannelInputSpec = CHANNEL_SPECS[4]!;
const SWIGGY_CORE_SPEC: ChannelInputSpec = CHANNEL_SPECS[0]!;

interface ThreeYearStageInput {
  year: number;
  label: string;
  activeStudents: number;
  ordersPerStudentMonth: number;
  fixedAndRackOpexCr: number;
}

const THREE_YEAR_STAGES: readonly ThreeYearStageInput[] = [
  {
    year: 1,
    label: "Year 1",
    activeStudents: 750_000,
    ordersPerStudentMonth: 8.5,
    fixedAndRackOpexCr: 76.0,
  },
  {
    year: 2,
    label: "Year 2",
    activeStudents: 1_650_000,
    ordersPerStudentMonth: 9.2,
    fixedAndRackOpexCr: 128.0,
  },
  {
    year: 3,
    label: "Year 3",
    activeStudents: 2_980_000,
    ordersPerStudentMonth: 10.0,
    fixedAndRackOpexCr: 190.96,
  },
];

const DESK_EATS_BASELINE = {
  graduatingCampusMau: 1_380_000,
  deskEatsRetentionRate: 0.45,
  annualCoreOrdersPerGrad: 36,
  swiggyCoreAovInr: SWIGGY_CORE_SPEC.aovInr,
} as const;

export const DEFAULT_SENSITIVITY_INPUTS: Readonly<SensitivityInputs> = {
  aovInr: CAMPUS_WAVE_SPEC.aovInr,
  batchSize: WAVE_RULES.targetBatch,
  cannibalizationHaircut: 0.25,
  activeMonths: 10,
  flatCampusFeeInr: PRICING_RULES.flatCampusFeeInr,
  deliveryGstRate: PRICING_RULES.deliveryGstRate,
  gigWelfareCessRate: PRICING_RULES.gigWelfareCessRate,
  deskEatsRetentionRate: DESK_EATS_BASELINE.deskEatsRetentionRate,
};

const SENSITIVITY_SWEEPS = {
  batchSize: [3.0, 3.8, 4.5, 5.0],
  aovInr: [160, 185, 211, 240],
  cannibalizationHaircut: [0.15, 0.25, 0.35],
  activeMonths: [8, 10, 11],
} as const;

// ---------------------------------------------------------------------------
// Core Formulas (SPEC.md §4.1 - §4.3)
// ---------------------------------------------------------------------------

function computeChannelUnitEconomics(
  spec: ChannelInputSpec,
  deliveryGstRate: number = PRICING_RULES.deliveryGstRate,
  gigWelfareCessRate: number = PRICING_RULES.gigWelfareCessRate
): ChannelUnitEconomics {
  const taxBaseInr = round2(spec.custDeliveryFeeInr + spec.custPlatformFeeInr);
  const deliveryGstCollectedInr = round2(taxBaseInr * deliveryGstRate);
  const gigCessCollectedInr = round2(taxBaseInr * gigWelfareCessRate);

  const commissionRevInr = round2(spec.aovInr * spec.commissionPct);
  const totalRevenueInr = round2(
    commissionRevInr +
      spec.custDeliveryFeeInr +
      spec.custPlatformFeeInr +
      spec.custPackagingFeeInr +
      spec.adAndCoFundRevInr
  );

  const riderCostPerOrderInr = round2(spec.riderTripPayoutInr / spec.batchSize);
  const gigWelfareCessCostInr = round2(riderCostPerOrderInr * gigWelfareCessRate);
  const deliveryGstSubsidyInr = round2(
    Math.max(0, riderCostPerOrderInr - spec.custDeliveryFeeInr) * deliveryGstRate
  );
  const paymentGatewayCostInr = round2(spec.aovInr * spec.pgPct);
  const shrinkageCostInr = round2(spec.aovInr * spec.shrinkagePct);

  const totalCostInr = round2(
    riderCostPerOrderInr +
      gigWelfareCessCostInr +
      deliveryGstSubsidyInr +
      spec.packagingAndRackCostInr +
      paymentGatewayCostInr +
      shrinkageCostInr +
      spec.promoAndLoyaltyCostInr
  );

  const cmInr = round2(totalRevenueInr - totalCostInr);
  const cmPct = round2((cmInr / spec.aovInr) * 100);

  const result: ChannelUnitEconomics = {
    channelId: spec.channelId,
    channelName: spec.channelName,
    isTeamBenchmark: spec.isTeamBenchmark,
    aovInr: spec.aovInr,
    batchSize: spec.batchSize,
    commissionPct: spec.commissionPct,
    custDeliveryFeeInr: spec.custDeliveryFeeInr,
    custPlatformFeeInr: spec.custPlatformFeeInr,
    custPackagingFeeInr: spec.custPackagingFeeInr,
    adAndCoFundRevInr: spec.adAndCoFundRevInr,
    riderTripPayoutInr: spec.riderTripPayoutInr,
    packagingAndRackCostInr: spec.packagingAndRackCostInr,
    pgPct: spec.pgPct,
    shrinkagePct: spec.shrinkagePct,
    promoAndLoyaltyCostInr: spec.promoAndLoyaltyCostInr,
    deliveryGstRate,
    gigWelfareCessRate,
    taxBaseInr,
    deliveryGstCollectedInr,
    gigCessCollectedInr,
    commissionRevInr,
    totalRevenueInr,
    riderCostPerOrderInr,
    gigWelfareCessCostInr,
    deliveryGstSubsidyInr,
    paymentGatewayCostInr,
    shrinkageCostInr,
    totalCostInr,
    cmInr,
    cmPct,
  };

  if (spec.assumptionsNote !== undefined) {
    result.assumptionsNote = spec.assumptionsNote;
  }

  return result;
}

function computeThreeYearModel(params: {
  activeAcademicMonths: number;
  cannibalizationHaircut: number;
  campusWaveAovInr: number;
  campusWaveCmPct: number;
}): ThreeYearModelSummary {
  const {
    activeAcademicMonths,
    cannibalizationHaircut,
    campusWaveAovInr,
    campusWaveCmPct,
  } = params;

  const years: ThreeYearProjectionRow[] = THREE_YEAR_STAGES.map((stage) => {
    const grossGovRaw =
      (stage.activeStudents *
        stage.ordersPerStudentMonth *
        activeAcademicMonths *
        campusWaveAovInr) /
      1e7;
    const grossGovCr = round2(grossGovRaw);
    const cannibalizedGovCr = round2(grossGovRaw * cannibalizationHaircut);
    const netGovCr = round2(grossGovRaw * (1 - cannibalizationHaircut));
    const contributionProfitCr = round2(netGovCr * (campusWaveCmPct / 100));
    const adjustedEbitdaCr = round2(contributionProfitCr - stage.fixedAndRackOpexCr);
    const ebitdaMarginPct =
      netGovCr > 0 ? round2((adjustedEbitdaCr / netGovCr) * 100) : 0;

    return {
      year: stage.year,
      label: stage.label,
      activeStudents: stage.activeStudents,
      ordersPerStudentMonth: stage.ordersPerStudentMonth,
      activeAcademicMonths,
      cannibalizationHaircut,
      campusWaveAovInr,
      campusWaveCmPct,
      grossGovCr,
      cannibalizedGovCr,
      netGovCr,
      contributionProfitCr,
      fixedAndRackOpexCr: stage.fixedAndRackOpexCr,
      adjustedEbitdaCr,
      ebitdaMarginPct,
    };
  });

  const cumGross = round2(years.reduce((sum, row) => sum + row.grossGovCr, 0));
  const cumCannibalized = round2(
    years.reduce((sum, row) => sum + row.cannibalizedGovCr, 0)
  );
  const cumNet = round2(years.reduce((sum, row) => sum + row.netGovCr, 0));
  const cumContribution = round2(
    years.reduce((sum, row) => sum + row.contributionProfitCr, 0)
  );
  const cumOpex = round2(
    years.reduce((sum, row) => sum + row.fixedAndRackOpexCr, 0)
  );
  const cumEbitda = round2(
    years.reduce((sum, row) => sum + row.adjustedEbitdaCr, 0)
  );
  const cumMarginPct = cumNet > 0 ? round2((cumEbitda / cumNet) * 100) : 0;

  return {
    assumptions: {
      activeAcademicMonths,
      cannibalizationHaircut,
      campusWaveAovInr,
      campusWaveCmPct,
    },
    years,
    cumulative: {
      grossGovCr: cumGross,
      cannibalizedGovCr: cumCannibalized,
      netGovCr: cumNet,
      contributionProfitCr: cumContribution,
      fixedAndRackOpexCr: cumOpex,
      adjustedEbitdaCr: cumEbitda,
      ebitdaMarginPct: cumMarginPct,
    },
  };
}

function computeDeskEatsLtv(
  deskEatsRetentionRate: number = DESK_EATS_BASELINE.deskEatsRetentionRate
): DeskEatsLtvReport {
  const retainedGraduates = round2(
    DESK_EATS_BASELINE.graduatingCampusMau * deskEatsRetentionRate
  );
  const deskEatsAnnualCoreFoodGovCr = round2(
    (retainedGraduates *
      DESK_EATS_BASELINE.annualCoreOrdersPerGrad *
      DESK_EATS_BASELINE.swiggyCoreAovInr) /
      1e7
  );

  return {
    graduatingCampusMau: DESK_EATS_BASELINE.graduatingCampusMau,
    deskEatsRetentionRate,
    retainedGraduates,
    annualCoreOrdersPerGrad: DESK_EATS_BASELINE.annualCoreOrdersPerGrad,
    swiggyCoreAovInr: DESK_EATS_BASELINE.swiggyCoreAovInr,
    deskEatsAnnualCoreFoodGovCr,
  };
}

// ---------------------------------------------------------------------------
// Query Parsing & Zod Validation
// ---------------------------------------------------------------------------

const STRICT_FINITE_NUMBER_REGEX = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function preprocessOptionalNumber(raw: unknown): unknown {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw === "number") {
    return raw;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "") {
      return undefined;
    }
    if (!STRICT_FINITE_NUMBER_REGEX.test(trimmed)) {
      return Number.NaN;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  }
  return Number.NaN;
}

function boundedOptionalNumber(min: number, max: number, label: string) {
  return z.preprocess(
    preprocessOptionalNumber,
    z
      .number({
        invalid_type_error: `${label} must be a valid finite number.`,
      })
      .finite(`${label} must be a finite number.`)
      .min(min, `${label} must be >= ${min}.`)
      .max(max, `${label} must be <= ${max}.`)
      .optional()
  );
}

const SensitivityOverridesSchema = z.object({
  aovInr: boundedOptionalNumber(80, 1000, "aovInr"),
  batchSize: boundedOptionalNumber(1, 10, "batchSize"),
  cannibalizationHaircut: boundedOptionalNumber(0, 0.8, "cannibalizationHaircut"),
  activeMonths: boundedOptionalNumber(1, 12, "activeMonths"),
  flatCampusFeeInr: boundedOptionalNumber(0, 30, "flatCampusFeeInr"),
  deliveryGstRate: boundedOptionalNumber(0, 0.28, "deliveryGstRate"),
  gigWelfareCessRate: boundedOptionalNumber(0, 0.2, "gigWelfareCessRate"),
  deskEatsRetentionRate: boundedOptionalNumber(0, 1, "deskEatsRetentionRate"),
});

const SENSITIVITY_QUERY_KEYS = [
  "aovInr",
  "batchSize",
  "cannibalizationHaircut",
  "activeMonths",
  "flatCampusFeeInr",
  "deliveryGstRate",
  "gigWelfareCessRate",
  "deskEatsRetentionRate",
] as const;

function readSingleQueryValue(
  query: URLSearchParams | Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
  if (query instanceof URLSearchParams) {
    const values = query.getAll(key);
    if (values.length === 0) return undefined;
    if (values.length > 1) {
      throw AnalyticsError.validation(`Duplicate query parameter "${key}" is not allowed.`);
    }
    return values[0];
  }

  const raw = query[key];
  if (raw === undefined) return undefined;
  if (Array.isArray(raw)) {
    if (raw.length === 0) return undefined;
    if (raw.length > 1) {
      throw AnalyticsError.validation(`Duplicate query parameter "${key}" is not allowed.`);
    }
    return raw[0];
  }
  return raw;
}

/**
 * Parses and validates optional sensitivity query parameters.
 * Empty string / whitespace-only values are coerced to `undefined` so defaults apply.
 */
export function parseSensitivityQuery(
  query: URLSearchParams | Record<string, string | string[] | undefined>
): Partial<SensitivityInputs> {
  const rawObject: Record<string, unknown> = {};
  for (const key of SENSITIVITY_QUERY_KEYS) {
    const value = readSingleQueryValue(query, key);
    if (value !== undefined) {
      rawObject[key] = value;
    }
  }

  const parsed = SensitivityOverridesSchema.safeParse(rawObject);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const field = firstIssue?.path.join(".") || "query";
    throw AnalyticsError.validation(
      `Invalid sensitivity parameter "${field}": ${firstIssue?.message ?? "validation failed"}`,
      { issues: parsed.error.issues }
    );
  }

  const result: Partial<SensitivityInputs> = {};
  for (const key of SENSITIVITY_QUERY_KEYS) {
    const val = parsed.data[key];
    if (val !== undefined) {
      result[key] = val;
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Scenario Evaluation & Public Pure Functions
// ---------------------------------------------------------------------------

function evaluateSensitivitySnapshot(
  inputs: SensitivityInputs
): SensitivityScenarioSnapshot {
  const campusWave = computeChannelUnitEconomics(
    {
      ...CAMPUS_WAVE_SPEC,
      aovInr: inputs.aovInr,
      batchSize: inputs.batchSize,
      custPlatformFeeInr: inputs.flatCampusFeeInr,
    },
    inputs.deliveryGstRate,
    inputs.gigWelfareCessRate
  );

  const threeYearModel = computeThreeYearModel({
    activeAcademicMonths: inputs.activeMonths,
    cannibalizationHaircut: inputs.cannibalizationHaircut,
    campusWaveAovInr: campusWave.aovInr,
    campusWaveCmPct: campusWave.cmPct,
  });

  const year3 = threeYearModel.years[2]!;
  const deskEatsLtv = computeDeskEatsLtv(inputs.deskEatsRetentionRate);

  return {
    campusWave,
    threeYearModel,
    year3NetGovCr: year3.netGovCr,
    year3AdjustedEbitdaCr: year3.adjustedEbitdaCr,
    year3EbitdaMarginPct: year3.ebitdaMarginPct,
    deskEatsLtv,
  };
}

function buildSweepPoint(
  parameterValue: number,
  inputs: SensitivityInputs
): SensitivitySweepPoint {
  const snapshot = evaluateSensitivitySnapshot(inputs);
  return {
    parameterValue,
    campusWaveCmInr: snapshot.campusWave.cmInr,
    campusWaveCmPct: snapshot.campusWave.cmPct,
    year3NetGovCr: snapshot.year3NetGovCr,
    year3AdjustedEbitdaCr: snapshot.year3AdjustedEbitdaCr,
    year3EbitdaMarginPct: snapshot.year3EbitdaMarginPct,
  };
}

/**
 * Computes the calibrated 5-channel unit-economics breakdown,
 * 3-Year Net GOV & Adjusted EBITDA model, and DeskEats Graduation LTV.
 */
export function computeUnitEconomicsReport(): UnitEconomicsReport {
  const channels = CHANNEL_SPECS.map((spec) => computeChannelUnitEconomics(spec));
  const campusWave = channels.find((c) => c.channelId === "campus-wave")!;

  const threeYearModel = computeThreeYearModel({
    activeAcademicMonths: DEFAULT_SENSITIVITY_INPUTS.activeMonths,
    cannibalizationHaircut: DEFAULT_SENSITIVITY_INPUTS.cannibalizationHaircut,
    campusWaveAovInr: campusWave.aovInr,
    campusWaveCmPct: campusWave.cmPct,
  });

  const deskEatsLtv = computeDeskEatsLtv(
    DEFAULT_SENSITIVITY_INPUTS.deskEatsRetentionRate
  );

  return {
    pricingRules: PRICING_RULES,
    channels,
    threeYearModel,
    deskEatsLtv,
  };
}

/**
 * Computes baseline vs. override sensitivity scenario, deltas, and 4-axis sweep matrix.
 */
export function computeSensitivityReport(
  overrides: Partial<SensitivityInputs> = {}
): SensitivityReport {
  const validated = SensitivityOverridesSchema.safeParse(overrides);
  if (!validated.success) {
    const firstIssue = validated.error.issues[0];
    const field = firstIssue?.path.join(".") || "overrides";
    throw AnalyticsError.validation(
      `Invalid sensitivity override "${field}": ${firstIssue?.message ?? "validation failed"}`,
      { issues: validated.error.issues }
    );
  }

  const inputs: SensitivityInputs = {
    aovInr: validated.data.aovInr ?? DEFAULT_SENSITIVITY_INPUTS.aovInr,
    batchSize: validated.data.batchSize ?? DEFAULT_SENSITIVITY_INPUTS.batchSize,
    cannibalizationHaircut:
      validated.data.cannibalizationHaircut ??
      DEFAULT_SENSITIVITY_INPUTS.cannibalizationHaircut,
    activeMonths:
      validated.data.activeMonths ?? DEFAULT_SENSITIVITY_INPUTS.activeMonths,
    flatCampusFeeInr:
      validated.data.flatCampusFeeInr ??
      DEFAULT_SENSITIVITY_INPUTS.flatCampusFeeInr,
    deliveryGstRate:
      validated.data.deliveryGstRate ?? DEFAULT_SENSITIVITY_INPUTS.deliveryGstRate,
    gigWelfareCessRate:
      validated.data.gigWelfareCessRate ??
      DEFAULT_SENSITIVITY_INPUTS.gigWelfareCessRate,
    deskEatsRetentionRate:
      validated.data.deskEatsRetentionRate ??
      DEFAULT_SENSITIVITY_INPUTS.deskEatsRetentionRate,
  };

  const baseline = evaluateSensitivitySnapshot(DEFAULT_SENSITIVITY_INPUTS);
  const scenario = evaluateSensitivitySnapshot(inputs);

  const deltas: SensitivityDeltas = {
    campusWaveCmInr: round2(scenario.campusWave.cmInr - baseline.campusWave.cmInr),
    campusWaveCmPctPoints: round2(
      scenario.campusWave.cmPct - baseline.campusWave.cmPct
    ),
    year3NetGovCr: round2(scenario.year3NetGovCr - baseline.year3NetGovCr),
    year3AdjustedEbitdaCr: round2(
      scenario.year3AdjustedEbitdaCr - baseline.year3AdjustedEbitdaCr
    ),
    year3EbitdaMarginPctPoints: round2(
      scenario.year3EbitdaMarginPct - baseline.year3EbitdaMarginPct
    ),
    deskEatsAnnualCoreFoodGovCr: round2(
      scenario.deskEatsLtv.deskEatsAnnualCoreFoodGovCr -
        baseline.deskEatsLtv.deskEatsAnnualCoreFoodGovCr
    ),
  };

  const sensitivityMatrix = {
    batchSize: SENSITIVITY_SWEEPS.batchSize.map((batchSize) =>
      buildSweepPoint(batchSize, { ...inputs, batchSize })
    ),
    aovInr: SENSITIVITY_SWEEPS.aovInr.map((aovInr) =>
      buildSweepPoint(aovInr, { ...inputs, aovInr })
    ),
    cannibalizationHaircut: SENSITIVITY_SWEEPS.cannibalizationHaircut.map(
      (cannibalizationHaircut) =>
        buildSweepPoint(cannibalizationHaircut, {
          ...inputs,
          cannibalizationHaircut,
        })
    ),
    activeMonths: SENSITIVITY_SWEEPS.activeMonths.map((activeMonths) =>
      buildSweepPoint(activeMonths, { ...inputs, activeMonths })
    ),
  };

  return {
    inputs,
    baseline,
    scenario,
    deltas,
    sensitivityMatrix,
  };
}
