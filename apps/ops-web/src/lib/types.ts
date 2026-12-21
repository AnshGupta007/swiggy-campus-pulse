import { z } from "zod";
import type {
  CampusSite,
  InstamartSku,
  KitchenClusterSummary,
  MealSlot,
  MessSkipLedgerEntry,
  RackCubbyRecord,
  SwiggyMcpMode,
  WaveEvent,
  WaveOrder,
  WaveParticipantOrder,
  WavePartnerRestaurant,
  WaveStatus,
} from "@campus-pulse/contracts";

export type ConnectionStatus =
  | "LIVE_WAVE_ENGINE"
  | "STANDALONE_MOCK"
  | "DEGRADED_FALLBACK";

export type PrepStage = "PREPARING" | "DISPATCHED" | "DROPPED_IN_RACK";

export type WaveTransitionAction =
  | "LOCK"
  | "DISPATCH"
  | "RACK_DROP"
  | "SEED_DEMO_ORDERS";

export interface WaveMetadataRecord {
  windowDate: string;
  closeTimeIso: string;
  createdAt: string;
  updatedAt: string;
  lockedAt: string | null;
  dispatchedAt: string | null;
  riderId: string | null;
  fallbackReason: string | null;
  clusterDistanceKm: number | null;
}

export interface AggregatedPrepItem {
  key: string;
  itemId: string;
  name: string;
  restaurantId: string;
  restaurantName: string;
  totalQuantity: number;
  isVeg: boolean;
  prepTimeMinutes: number;
  kind: "FOOD" | "INSTAMART";
}

export interface OpsWaveDetail {
  wave: WaveOrder;
  metadata: WaveMetadataRecord;
  orders: WaveParticipantOrder[];
  events: WaveEvent[];
  clusterAnalysis: {
    winningCluster: KitchenClusterSummary | null;
    candidateClusters: KitchenClusterSummary[];
  };
  prepStage: PrepStage;
  sealedOrderIds: string[];
  pickedBagOrderIds: string[];
  qrVerifiedRackId: string | null;
  qrVerifiedAt: string | null;
  dropProofPreviewUrl: string | null;
  remoteDropPhotoUrl: string | null;
  droppedAt: string | null;
}

export interface RackCapacitySummary {
  total: number;
  available: number;
  assigned: number;
  dropped: number;
  unlocked: number;
  expired: number;
}

export interface OpsRackOverview {
  rackId: string;
  site: CampusSite;
  capacity: RackCapacitySummary;
  pickupWindowMinutes: number;
  cubbies: RackCubbyRecord[];
}

export interface RiderEarningsComparison {
  corridorMaxDistanceKm: number;
  targetBatchBags: number;
  campusPulse: {
    label: string;
    netHourlyInr: number;
    upliftPercent: number;
    waitMinutesPerOrder: number;
    waitReductionPercent: number;
    corridorLabel: string;
    batchLabel: string;
  };
  soloBaseline: {
    label: string;
    netHourlyInr: number;
    waitMinutesPerOrder: number;
    corridorLabel: string;
    batchLabel: string;
  };
  completedDropsToday: number;
  activeSessionBonusInr: number;
}

export interface GateSiteCongestionMetric {
  siteId: string;
  siteName: string;
  gateRackId: string;
  soloBikesPerWindow: number;
  waveBikesPerWindow: number;
  bikeReductionPercent: number;
  cubbyOccupiedCount: number;
  cubbyTotalCount: number;
  activeWindows: number;
}

export interface GateCongestionMetrics {
  headlineBikeReductionPercent: number;
  soloBikesDaily: number;
  waveBikesDaily: number;
  bikesSavedDaily: number;
  avgGateDwellMinutes: number;
  sites: GateSiteCongestionMetric[];
}

export interface EatRightWellnessMetrics {
  avgEatRightScore: number;
  avgProteinGramsPerOrder: number;
  healthyAnd99AdoptionPercent: number;
  dineCashEarnedPerOrderInr: number;
  totalDineCashVelocityInr: number;
  eatRightOrdersCount: number;
  store99OrdersCount: number;
}

export interface HostelMessSkipAggregate {
  hostelId: string;
  hostelName: string;
  eligible: boolean;
  dailySkipHeadcount: number;
  monthlySkipHeadcount: number;
  contractorProfitDailyInr: number;
  messFundDailyInr: number;
  studentCreditDailyInr: number;
  mealBreakdown: Record<MealSlot, number>;
}

export interface MessSkipAdminLedger {
  rules: {
    messSavedInr: number;
    contractorGainInr: number;
    messFundContributionInr: number;
    brandCoFundInr: number;
    studentCreditInr: number;
    cutoffHoursBeforeMeal: number;
    maxSkipsPerMonth: number;
    creditExpiryDays: number;
  };
  dailyTotalHeadcount: number;
  totalContractorProfitDailyInr: number;
  totalMessRawSavedDailyInr: number;
  totalMessFundDailyInr: number;
  totalStudentCreditDailyInr: number;
  hostels: HostelMessSkipAggregate[];
  recentEntries: MessSkipLedgerEntry[];
}

export interface SponsorSlot {
  slotId: string;
  rackId: string;
  siteId: string;
  siteName: string;
  placement: string;
  brandName: string;
  category: string;
  monthlyFeeInr: number;
  dailyImpressions: number;
  status: "ACTIVE" | "AVAILABLE";
  capexTargetInr: number;
  termMonths: number;
}

export interface SponsorCapexSummary {
  rackCapexTargetInr: number;
  totalMonthlyCommitmentsInr: number;
  annualizedCommitmentsInr: number;
  capexRecoveryPercent: number;
  activeSlotCount: number;
  totalSlotCount: number;
  slots: SponsorSlot[];
}

export interface OpsBootstrapPayload {
  connectionStatus: ConnectionStatus;
  mcpMode: SwiggyMcpMode;
  standaloneOnly: boolean;
  waveEngineUrl: string;
  lastSyncedAt: string;
  fallbackReason: string | null;
  lastErrorAt: string | null;
  selectedSiteId: string;
  sites: CampusSite[];
  restaurants: WavePartnerRestaurant[];
  instamartSkus: InstamartSku[];
  waves: OpsWaveDetail[];
  racks: Record<string, OpsRackOverview>;
  riderEarnings: RiderEarningsComparison;
  gateCongestion: GateCongestionMetrics;
  eatRightWellness: EatRightWellnessMetrics;
  messSkipLedger: MessSkipAdminLedger;
  sponsorCapex: SponsorCapexSummary;
}

export const TransitionWaveBodySchema = z.object({
  action: z.enum(["LOCK", "DISPATCH", "RACK_DROP", "SEED_DEMO_ORDERS"]),
  riderId: z.string().min(1).optional(),
  remoteDropPhotoUrl: z
    .string()
    .url()
    .refine(
      (u) => /^https?:\/\//i.test(u),
      "remoteDropPhotoUrl must be an http(s) URL"
    )
    .optional(),
  dropProofPreviewUrl: z.string().min(1).optional(),
  overrideSealCheck: z.boolean().optional().default(false),
});
export type TransitionWaveBody = z.infer<typeof TransitionWaveBodySchema>;

export const SealToggleBodySchema = z.object({
  orderId: z.string().min(1).optional(),
  orderIds: z.array(z.string().min(1)).optional(),
  sealed: z.boolean(),
});
export type SealToggleBody = z.infer<typeof SealToggleBodySchema>;

export const VerifyQrBodySchema = z.object({
  waveId: z.string().min(1),
  expectedRackId: z.string().min(1),
  scannedCode: z.string().trim().min(1, "QR code or Rack ID is required"),
  pickedOrderIds: z.array(z.string().min(1)).optional(),
});
export type VerifyQrBody = z.infer<typeof VerifyQrBodySchema>;

export const SponsorSlotToggleBodySchema = z.object({
  slotId: z.string().min(1),
  status: z.enum(["ACTIVE", "AVAILABLE"]).optional(),
  brandName: z.string().trim().min(1).max(64).optional(),
});
export type SponsorSlotToggleBody = z.infer<typeof SponsorSlotToggleBodySchema>;

export function statusToPrepStage(status: WaveStatus): PrepStage {
  if (status === "RACK_DROPPED") return "DROPPED_IN_RACK";
  if (status === "DISPATCHED") return "DISPATCHED";
  return "PREPARING";
}
