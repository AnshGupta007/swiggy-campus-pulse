import type {
  CampusSite,
  MessSkipCredit,
  PRICING_RULES,
  SquadSplitSession,
  WaveOrder,
} from "@campus-pulse/contracts";

// ---------------------------------------------------------------------------
// Upstream & Mode Status Types
// ---------------------------------------------------------------------------

export type DataSourceMode = "mock" | "live" | "mock-fallback";

export interface UpstreamProbeStatus {
  ok: boolean;
  status: number | null;
  error?: string;
}

export interface UpstreamSitesProbeStatus extends UpstreamProbeStatus {
  siteCount: number | null;
}

export interface LiveUpstreamStatus {
  probedAt: string;
  allReachable: boolean;
  waveEngineHealth: UpstreamProbeStatus;
  waveEngineSites: UpstreamSitesProbeStatus;
  mcpOrchHealth: UpstreamProbeStatus;
}

export interface UpstreamContext {
  dataSource: DataSourceMode;
  upstream: LiveUpstreamStatus | null;
}

// ---------------------------------------------------------------------------
// CFO Unit-Economics & Sensitivity Types
// ---------------------------------------------------------------------------

export type CfoChannelId =
  | "swiggy-core"
  | "one-lite-solo"
  | "toing"
  | "rapido-ownly"
  | "campus-wave";

export interface ChannelUnitEconomics {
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
  deliveryGstRate: number;
  gigWelfareCessRate: number;
  taxBaseInr: number;
  deliveryGstCollectedInr: number;
  gigCessCollectedInr: number;
  commissionRevInr: number;
  totalRevenueInr: number;
  riderCostPerOrderInr: number;
  gigWelfareCessCostInr: number;
  deliveryGstSubsidyInr: number;
  paymentGatewayCostInr: number;
  shrinkageCostInr: number;
  totalCostInr: number;
  cmInr: number;
  cmPct: number;
}

export interface ThreeYearProjectionRow {
  year: number;
  label: string;
  activeStudents: number;
  ordersPerStudentMonth: number;
  activeAcademicMonths: number;
  cannibalizationHaircut: number;
  campusWaveAovInr: number;
  campusWaveCmPct: number;
  grossGovCr: number;
  cannibalizedGovCr: number;
  netGovCr: number;
  contributionProfitCr: number;
  fixedAndRackOpexCr: number;
  adjustedEbitdaCr: number;
  ebitdaMarginPct: number;
}

export interface ThreeYearModelSummary {
  assumptions: {
    activeAcademicMonths: number;
    cannibalizationHaircut: number;
    campusWaveAovInr: number;
    campusWaveCmPct: number;
  };
  years: ThreeYearProjectionRow[];
  cumulative: {
    grossGovCr: number;
    cannibalizedGovCr: number;
    netGovCr: number;
    contributionProfitCr: number;
    fixedAndRackOpexCr: number;
    adjustedEbitdaCr: number;
    ebitdaMarginPct: number;
  };
}

export interface DeskEatsLtvReport {
  graduatingCampusMau: number;
  deskEatsRetentionRate: number;
  retainedGraduates: number;
  annualCoreOrdersPerGrad: number;
  swiggyCoreAovInr: number;
  deskEatsAnnualCoreFoodGovCr: number;
}

export interface UnitEconomicsReport {
  dataSource?: DataSourceMode;
  upstream?: LiveUpstreamStatus | null;
  pricingRules: typeof PRICING_RULES;
  channels: ChannelUnitEconomics[];
  threeYearModel: ThreeYearModelSummary;
  deskEatsLtv: DeskEatsLtvReport;
}

export interface SensitivityInputs {
  aovInr: number;
  batchSize: number;
  cannibalizationHaircut: number;
  activeMonths: number;
  flatCampusFeeInr: number;
  deliveryGstRate: number;
  gigWelfareCessRate: number;
  deskEatsRetentionRate: number;
}

export interface SensitivityScenarioSnapshot {
  campusWave: ChannelUnitEconomics;
  threeYearModel: ThreeYearModelSummary;
  year3NetGovCr: number;
  year3AdjustedEbitdaCr: number;
  year3EbitdaMarginPct: number;
  deskEatsLtv: DeskEatsLtvReport;
}

export interface SensitivityDeltas {
  campusWaveCmInr: number;
  campusWaveCmPctPoints: number;
  year3NetGovCr: number;
  year3AdjustedEbitdaCr: number;
  year3EbitdaMarginPctPoints: number;
  deskEatsAnnualCoreFoodGovCr: number;
}

export interface SensitivitySweepPoint {
  parameterValue: number;
  campusWaveCmInr: number;
  campusWaveCmPct: number;
  year3NetGovCr: number;
  year3AdjustedEbitdaCr: number;
  year3EbitdaMarginPct: number;
}

export interface SensitivityReport {
  dataSource?: DataSourceMode;
  upstream?: LiveUpstreamStatus | null;
  inputs: SensitivityInputs;
  baseline: SensitivityScenarioSnapshot;
  scenario: SensitivityScenarioSnapshot;
  deltas: SensitivityDeltas;
  sensitivityMatrix: {
    batchSize: SensitivitySweepPoint[];
    aovInr: SensitivitySweepPoint[];
    cannibalizationHaircut: SensitivitySweepPoint[];
    activeMonths: SensitivitySweepPoint[];
  };
}

// ---------------------------------------------------------------------------
// 20-Site CRT Pilot Tracker Types
// ---------------------------------------------------------------------------

export type CrtArm = "TREATMENT" | "CONTROL";

export interface CrtSiteMetric {
  siteId: string;
  campusName: string;
  city: string;
  arm: CrtArm;
  panelStudents: number;
  avgBatchSize: number;
  ordersPerStudentMonth: number;
  riderPayLiftPct: number;
  shrinkagePct: number;
  foodCmPct: number;
}

export type CrtStageGateId =
  | "BATCH_SIZE"
  | "FREQUENCY_LIFT"
  | "RIDER_PAY_LIFT"
  | "SHRINKAGE"
  | "FOOD_CM";

export interface CrtStageGateResult {
  gateId: CrtStageGateId;
  label: string;
  thresholdLabel: string;
  actualValue: number;
  actualLabel: string;
  passed: boolean;
  details?: string;
}

export interface CrtPilotOptions {
  icc?: number;
  clusterSize?: number;
  alpha?: number;
  sigma?: number;
  scenario?: "baseline" | "fail-demo";
}

export interface CrtPowerSummary {
  clustersPerArm: number;
  treatmentClusters: number;
  controlClusters: number;
  clusterSize: number;
  totalPanelStudents: number;
  icc: number;
  alpha: number;
  sigma: number;
  designEffect: number;
  effectiveSampleSizePerArm: number;
  seDiff: number;
  deltaMde: number;
  statisticalPower: number;
  statisticalPowerPct: number;
  meets80PctPower: boolean;
}

export interface CrtArmSummary {
  siteCount: number;
  avgBatchSize: number;
  avgOrdersPerStudentMonth: number;
  avgRiderPayLiftPct: number;
  avgShrinkagePct: number;
  avgFoodCmPct: number;
}

export interface CrtPilotReport {
  dataSource?: DataSourceMode;
  upstream?: LiveUpstreamStatus | null;
  scenario: "baseline" | "fail-demo" | "custom";
  design: {
    totalSites: number;
    treatmentSitesCount: number;
    controlSitesCount: number;
  };
  power: CrtPowerSummary;
  comparison: {
    treatment: CrtArmSummary;
    control: CrtArmSummary;
    frequencyDiff: number;
    frequencyLiftPct: number;
    tStatistic: number;
    degreesOfFreedom: number;
    pValue: number;
  };
  stageGates: CrtStageGateResult[];
  allGatesPassed: boolean;
  treatmentSites: CrtSiteMetric[];
  controlSites: CrtSiteMetric[];
}

// ---------------------------------------------------------------------------
// 1-Click Exam-Night Demo Seeder Types
// ---------------------------------------------------------------------------

export interface ExamNightRackDrop {
  rackId: string;
  cubbyId: string;
  fifthFriendOrderId: string;
  fifthFriendStudentId: string;
  fifthFriendName: string;
  dropDurationMinutes: number;
  pickupWindowMinutes: number;
  tamperSealVerified: boolean;
  sealToken: string;
}

export interface ExamNightWeekendRedemption {
  platform: string;
  venueName: string;
  slotLabel: string;
  dineCashEarnedWaveInr: number;
  dineCashRedeemedInr: number;
  baseBillInr: number;
  netPayableInr: number;
  status: "REDEEMED";
}

export interface ExamNightTimelineStep {
  step: number;
  title: string;
  timestamp: string;
  status: string;
  detail: string;
}

export interface ExamNightSeedPayload {
  dataSource?: DataSourceMode;
  upstream?: LiveUpstreamStatus | null;
  scenarioId: string;
  seededAt: string;
  site: CampusSite;
  waveLocked: WaveOrder;
  waveCompleted: WaveOrder;
  squadSplit: SquadSplitSession;
  messSkipCredits: MessSkipCredit[];
  rackDrop: ExamNightRackDrop;
  weekendRedemption: ExamNightWeekendRedemption;
  timeline: ExamNightTimelineStep[];
}
