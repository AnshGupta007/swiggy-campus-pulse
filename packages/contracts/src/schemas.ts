import { z } from "zod";
import {
  MEAL_SLOTS,
  MESS_SKIP_RULES,
  MESS_SKIP_STATUSES,
  SITE_TYPES,
  SWIGGY_MCP_MODES,
  UPI_STATUSES,
  WAVE_RULES,
  WAVE_STATUSES,
} from "./constants.js";

// ---------------------------------------------------------------------------
// Primitive helpers
// ---------------------------------------------------------------------------

export const IsoDateTimeSchema = z.string().datetime({ offset: true });
export const TimeHHmmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:mm 24-hour time");
export const DateYYYYMMDDSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date");
export const MonthKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Expected YYYY-MM month key");

export const GeoPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type GeoPoint = z.infer<typeof GeoPointSchema>;

export const SwiggyMcpModeSchema = z.enum(SWIGGY_MCP_MODES);
export const SiteTypeSchema = z.enum(SITE_TYPES);
export const WaveStatusSchema = z.enum(WAVE_STATUSES);
export const UpiStatusSchema = z.enum(UPI_STATUSES);
export const MessSkipStatusSchema = z.enum(MESS_SKIP_STATUSES);
export const MealSlotSchema = z.enum(MEAL_SLOTS);

// ---------------------------------------------------------------------------
// FROZEN SHARED INTERFACES (Do not alter shape without updating all phases)
// ---------------------------------------------------------------------------

export const CampusSiteSchema = z.object({
  siteId: z.string().min(1),
  name: z.string().min(1),
  type: SiteTypeSchema,
  gateRackId: z.string().min(1),
  totalCubbies: z.number().int().positive(),
  activeWaveWindows: z.array(TimeHHmmSchema).min(1),
});
export type CampusSite = z.infer<typeof CampusSiteSchema>;

export const WaveOrderSchema = z.object({
  waveId: z.string().min(1),
  siteId: z.string().min(1),
  windowTime: TimeHHmmSchema,
  status: WaveStatusSchema,
  ordersCount: z.number().int().nonnegative(),
  minBatch: z.literal(WAVE_RULES.minBatch),
  targetBatch: z.literal(WAVE_RULES.targetBatch),
  restaurantIds: z.array(z.string().min(1)),
  cubbyAssignments: z.record(z.string(), z.string()),
});
export type WaveOrder = z.infer<typeof WaveOrderSchema>;

export const SquadSplitItemSchema = z.object({
  skuId: z.string().min(1),
  name: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPriceInr: z.number().nonnegative(),
});
export type SquadSplitItem = z.infer<typeof SquadSplitItemSchema>;

export const SquadSplitMemberSchema = z.object({
  userId: z.string().min(1),
  name: z.string().min(1),
  items: z.array(SquadSplitItemSchema),
  shareInr: z.number().nonnegative(),
  upiStatus: UpiStatusSchema,
});
export type SquadSplitMember = z.infer<typeof SquadSplitMemberSchema>;

export const SquadSplitSessionSchema = z.object({
  splitId: z.string().min(1),
  waveId: z.string().min(1),
  totalAmountInr: z.number().nonnegative(),
  members: z.array(SquadSplitMemberSchema).min(1),
  dineCashEarned: z.number().nonnegative(),
});
export type SquadSplitSession = z.infer<typeof SquadSplitSessionSchema>;

export const MessSkipCreditSchema = z.object({
  studentId: z.string().min(1),
  hostelId: z.string().min(1),
  mealSlot: MealSlotSchema,
  skippedAt: IsoDateTimeSchema,
  messSavedInr: z.literal(MESS_SKIP_RULES.messSavedInr),
  contractorGainInr: z.literal(MESS_SKIP_RULES.contractorGainInr),
  studentCreditInr: z.literal(MESS_SKIP_RULES.studentCreditInr),
  status: MessSkipStatusSchema,
});
export type MessSkipCredit = z.infer<typeof MessSkipCreditSchema>;

// ---------------------------------------------------------------------------
// Extended Ledger & Domain Schemas (Phase 1+ compatible companions)
// ---------------------------------------------------------------------------

export const MessSkipEffectiveStatusSchema = z.enum(["CREDITED", "REDEEMED", "EXPIRED"]);
export type MessSkipEffectiveStatus = z.infer<typeof MessSkipEffectiveStatusSchema>;

export const MessSkipLedgerEntrySchema = MessSkipCreditSchema.extend({
  creditId: z.string().min(1),
  mealDate: DateYYYYMMDDSchema,
  mealStartsAt: IsoDateTimeSchema,
  monthKey: MonthKeySchema,
  messFundContributionInr: z.literal(MESS_SKIP_RULES.messFundContributionInr),
  brandCoFundInr: z.literal(MESS_SKIP_RULES.brandCoFundInr),
  expiresAt: IsoDateTimeSchema,
  redeemedAt: IsoDateTimeSchema.nullable(),
  effectiveStatus: MessSkipEffectiveStatusSchema.optional(),
});
export type MessSkipLedgerEntry = z.infer<typeof MessSkipLedgerEntrySchema>;

export const MenuItemSchema = z.object({
  itemId: z.string().min(1),
  name: z.string().min(1),
  priceInr: z.number().positive(),
  category: z.enum(["MEAL", "BOWL", "SNACK", "BEVERAGE", "COMBO", "DESSERT"]),
  isVeg: z.boolean(),
  calories: z.number().int().positive(),
  proteinG: z.number().nonnegative(),
  eatRightScore: z.number().min(0).max(100),
  prepTimeMinutes: z.number().int().positive(),
  is99Store: z.boolean().default(false),
});
export type MenuItem = z.infer<typeof MenuItemSchema>;

export const RestaurantTagSchema = z.enum(["99_STORE", "EAT_RIGHT", "LATE_NIGHT", "HIGH_PROTEIN"]);
export type RestaurantTag = z.infer<typeof RestaurantTagSchema>;

export const WavePartnerRestaurantSchema = z.object({
  restaurantId: z.string().min(1),
  name: z.string().min(1),
  cuisine: z.string().min(1),
  tags: z.array(RestaurantTagSchema),
  clusterLabel: z.string().min(1),
  geo: GeoPointSchema,
  rating: z.number().min(1).max(5),
  avgPrepMinutes: z.number().int().positive(),
  menu: z.array(MenuItemSchema).min(1),
});
export type WavePartnerRestaurant = z.infer<typeof WavePartnerRestaurantSchema>;

export const InstamartSkuSchema = z.object({
  skuId: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(["DRINKS", "NOODLES", "DAIRY", "SNACKS", "RECOVERY", "ESSENTIALS"]),
  packSize: z.string().min(1),
  priceInr: z.number().positive(),
  mrpInr: z.number().positive(),
  isNightDrop: z.boolean(),
  inStock: z.boolean(),
  calories: z.number().int().positive().optional(),
  proteinG: z.number().nonnegative().optional(),
});
export type InstamartSku = z.infer<typeof InstamartSkuSchema>;

export const StudentProfileSchema = z.object({
  studentId: z.string().min(1),
  name: z.string().min(1),
  hostelId: z.string().min(1),
  roomNumber: z.string().min(1),
  floorLabel: z.string().min(1),
  waveStreak: z.number().int().nonnegative(),
  eatRightScore: z.number().min(0).max(100),
  dineCashBalanceInr: z.number().nonnegative(),
});
export type StudentProfile = z.infer<typeof StudentProfileSchema>;

export const PricingBreakdownSchema = z.object({
  mode: z.enum(["WAVE", "FALLBACK_ECO"]),
  foodSubtotalInr: z.number().nonnegative(),
  instamartSubtotalInr: z.number().nonnegative(),
  subtotalInr: z.number().nonnegative(),
  deliveryFeeInr: z.number().nonnegative(),
  packagingFeeInr: z.number().nonnegative(),
  flatCampusFeeInr: z.number().nonnegative(),
  taxBaseInr: z.number().nonnegative(),
  deliveryGstRate: z.number().nonnegative(),
  deliveryGstInr: z.number().nonnegative(),
  gigWelfareCessRate: z.number().nonnegative(),
  gigWelfareCessInr: z.number().nonnegative(),
  creditsAppliedInr: z.number().nonnegative(),
  totalPayableInr: z.number().nonnegative(),
  dineCashEarnedInr: z.number().nonnegative(),
  instamartMinCartSatisfied: z.boolean(),
  studentSavingsVsEcoInr: z.number(),
});
export type PricingBreakdown = z.infer<typeof PricingBreakdownSchema>;

export const OrderRoutingSchema = z.enum(["WAVE", "FALLBACK_ECO"]);
export type OrderRouting = z.infer<typeof OrderRoutingSchema>;

export const WaveItemInputSchema = z.object({
  itemId: z.string().min(1),
  name: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPriceInr: z.number().positive(),
});
export type WaveItemInput = z.infer<typeof WaveItemInputSchema>;

export const InstamartCartItemSchema = z.object({
  skuId: z.string().min(1),
  quantity: z.number().int().positive(),
});
export type InstamartCartItem = z.infer<typeof InstamartCartItemSchema>;

export const WaveParticipantOrderSchema = z.object({
  orderId: z.string().min(1),
  waveId: z.string().min(1),
  siteId: z.string().min(1),
  studentId: z.string().min(1),
  studentName: z.string().min(1),
  roomNumber: z.string().optional(),
  restaurantId: z.string().min(1),
  items: z.array(WaveItemInputSchema).min(1),
  instamartItems: z.array(
    z.object({
      skuId: z.string().min(1),
      name: z.string().min(1),
      quantity: z.number().int().positive(),
      unitPriceInr: z.number().positive(),
    })
  ),
  pricing: PricingBreakdownSchema,
  routing: OrderRoutingSchema,
  routingReason: z.string().optional(),
  cubbyId: z.string().optional(),
  joinedAt: IsoDateTimeSchema,
});
export type WaveParticipantOrder = z.infer<typeof WaveParticipantOrderSchema>;

export const WaveEventTypeSchema = z.enum([
  "WAVE_OPENED",
  "ORDER_JOINED",
  "NUDGE_FLOORMATES",
  "WAVE_THRESHOLD_MET",
  "WAVE_LOCKED",
  "FALLBACK_ECO_TRIGGERED",
  "CUBBIES_RESERVED",
  "WAVE_DISPATCHED",
  "RACK_DROPPED",
  "CUBBY_UNLOCKED",
]);
export type WaveEventType = z.infer<typeof WaveEventTypeSchema>;

export const WaveEventSchema = z.object({
  eventId: z.string().min(1),
  waveId: z.string().min(1),
  type: WaveEventTypeSchema,
  message: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  emittedAt: IsoDateTimeSchema,
});
export type WaveEvent = z.infer<typeof WaveEventSchema>;

export const KitchenClusterSummarySchema = z.object({
  restaurantIds: z.array(z.string().min(1)),
  restaurantNames: z.array(z.string().min(1)),
  pairwiseDistanceKm: z.number().nonnegative(),
  coveredOrderCount: z.number().int().nonnegative(),
  subtotalInr: z.number().nonnegative(),
  withinConstraints: z.boolean(),
});
export type KitchenClusterSummary = z.infer<typeof KitchenClusterSummarySchema>;

export const CubbyStatusSchema = z.enum(["AVAILABLE", "ASSIGNED", "DROPPED", "UNLOCKED", "EXPIRED"]);
export type CubbyStatus = z.infer<typeof CubbyStatusSchema>;

export const RackCubbyRecordSchema = z.object({
  rackId: z.string().min(1),
  cubbyId: z.string().min(1),
  status: CubbyStatusSchema,
  waveId: z.string().nullable(),
  orderId: z.string().nullable(),
  studentId: z.string().nullable(),
  qrSealToken: z.string().nullable(),
  qrUnlockPayload: z.string().nullable(),
  otp: z.string().nullable(),
  riderId: z.string().nullable(),
  dropPhotoUrl: z.string().nullable(),
  tamperSealVerified: z.boolean(),
  assignedAt: IsoDateTimeSchema.nullable(),
  droppedAt: IsoDateTimeSchema.nullable(),
  pickupDeadlineAt: IsoDateTimeSchema.nullable(),
  unlockedAt: IsoDateTimeSchema.nullable(),
});
export type RackCubbyRecord = z.infer<typeof RackCubbyRecordSchema>;

// ---------------------------------------------------------------------------
// API Request & Response Schemas (Phase 1 endpoints)
// ---------------------------------------------------------------------------

export const JoinWaveRequestSchema = z.object({
  siteId: z.string().min(1),
  windowTime: TimeHHmmSchema,
  studentId: z.string().min(1),
  studentName: z.string().min(1).optional(),
  roomNumber: z.string().min(1).optional(),
  restaurantId: z.string().min(1),
  items: z.array(WaveItemInputSchema).min(1),
  instamartItems: z.array(InstamartCartItemSchema).optional().default([]),
  applyMessCreditInr: z.number().nonnegative().optional().default(0),
  joinedAt: IsoDateTimeSchema.optional(),
  windowDate: DateYYYYMMDDSchema.optional(),
});
export type JoinWaveRequest = z.infer<typeof JoinWaveRequestSchema>;

export const EvaluateWaveRequestSchema = z.object({
  minutesRemaining: z.number().finite().optional(),
  evaluatedAt: IsoDateTimeSchema.optional(),
  autoAssignCubbies: z.boolean().optional().default(true),
});
export type EvaluateWaveRequest = z.infer<typeof EvaluateWaveRequestSchema>;

export const DispatchWaveRequestSchema = z.object({
  riderId: z.string().min(1).optional(),
  dispatchedAt: IsoDateTimeSchema.optional(),
});
export type DispatchWaveRequest = z.infer<typeof DispatchWaveRequestSchema>;

export const RackAssignRequestSchema = z.object({
  waveId: z.string().min(1).optional(),
  orderId: z.string().min(1).optional(),
  orderIds: z.array(z.string().min(1)).optional(),
  studentId: z.string().min(1).optional(),
  riderId: z.string().min(1).optional(),
  dropPhotoUrl: z.string().url().optional(),
  droppedAt: IsoDateTimeSchema.optional(),
  tamperSealVerified: z.boolean().optional().default(false),
  assignedAt: IsoDateTimeSchema.optional(),
});
export type RackAssignRequest = z.infer<typeof RackAssignRequestSchema>;

export const RackUnlockRequestSchema = z.object({
  cubbyId: z.string().min(1),
  orderId: z.string().min(1).optional(),
  studentId: z.string().min(1).optional(),
  otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits").optional(),
  qrSealToken: z.string().min(1).optional(),
  unlockedAt: IsoDateTimeSchema.optional(),
}).refine((val) => Boolean(val.otp || val.qrSealToken), {
  message: "Either otp or qrSealToken is required to unlock a thermal rack cubby",
});
export type RackUnlockRequest = z.infer<typeof RackUnlockRequestSchema>;

export const MessSkipRequestSchema = z.object({
  studentId: z.string().min(1),
  hostelId: z.string().min(1),
  mealSlot: MealSlotSchema,
  mealDate: DateYYYYMMDDSchema.optional(),
  mealStartsAt: IsoDateTimeSchema.optional(),
  skippedAt: IsoDateTimeSchema.optional(),
});
export type MessSkipRequest = z.infer<typeof MessSkipRequestSchema>;

export const RedeemMessCreditRequestSchema = z.object({
  studentId: z.string().min(1).optional(),
  waveId: z.string().min(1).optional(),
  orderId: z.string().min(1).optional(),
  redeemedAt: IsoDateTimeSchema.optional(),
});
export type RedeemMessCreditRequest = z.infer<typeof RedeemMessCreditRequestSchema>;

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.string(),
  version: z.string(),
  mode: SwiggyMcpModeSchema,
  store: z.enum(["sqlite", "memory"]),
  uptimeSeconds: z.number().nonnegative(),
  timestamp: IsoDateTimeSchema,
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
