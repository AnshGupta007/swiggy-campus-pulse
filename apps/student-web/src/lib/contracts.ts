import { z } from "zod";

/**
 * Local contract mirror aligned verbatim with /packages/contracts frozen interfaces.
 * Kept self-contained inside apps/student-web so Phase 3 builds and runs offline
 * in isolation even while sibling phases modify shared packages.
 */

export const PRICING_RULES = {
  WAVE_DELIVERY_FEE_INR: 0,
  WAVE_PACKAGING_FEE_INR: 0,
  FLAT_CAMPUS_FEE_INR: 5,
  DINECASH_EARNED_PER_ORDER_INR: 10,
  INSTAMART_MIN_CART_INR: 99,
  DELIVERY_GST_RATE: 0.05,
  FOOD_GST_RATE: 0.05,
  GIG_WELFARE_CESS_RATE: 0.03,
  FALLBACK_ECO_DELIVERY_FEE_INR: 29,
  FALLBACK_ECO_PACKAGING_FEE_INR: 12,
  MESS_SKIP_SAVED_INR: 65,
  MESS_SKIP_CONTRACTOR_GAIN_INR: 35,
  MESS_SKIP_FUND_CONTRIBUTION_INR: 30,
  MESS_SKIP_BRAND_COFUND_INR: 15,
  MESS_SKIP_STUDENT_CREDIT_INR: 45,
  MESS_SKIP_CUTOFF_HOURS: 2,
  MESS_SKIP_MAX_PER_MONTH: 15,
} as const;

export const BRAND_TOKENS = {
  SWIGGY_ORANGE: "#FC8019",
  SWIGGY_ORANGE_INK: "#C25500",
  CHARCOAL: "#1C1C24",
  CANVAS: "#F6F6F9",
  SURFACE: "#FFFFFF",
} as const;

export const SwiggyMcpModeSchema = z.enum(["mock", "live"]);
export type SwiggyMcpMode = z.infer<typeof SwiggyMcpModeSchema>;

// ---------------------------------------------------------------------------
// FROZEN SHARED INTERFACES (Part A)
// ---------------------------------------------------------------------------

export const CampusSiteTypeSchema = z.enum(["HOSTEL", "PG_HUB"]);
export type CampusSiteType = z.infer<typeof CampusSiteTypeSchema>;

export const CampusSiteSchema = z.object({
  siteId: z.string().min(1),
  name: z.string().min(1),
  type: CampusSiteTypeSchema,
  gateRackId: z.string().min(1),
  totalCubbies: z.number().int().positive(),
  activeWaveWindows: z.array(z.string().min(1)).min(1),
});
export type CampusSite = z.infer<typeof CampusSiteSchema>;

export const WaveStatusSchema = z.enum([
  "OPEN",
  "LOCKED",
  "FALLBACK_ECO",
  "DISPATCHED",
  "RACK_DROPPED",
]);
export type WaveStatus = z.infer<typeof WaveStatusSchema>;

export const WaveOrderSchema = z.object({
  waveId: z.string().min(1),
  siteId: z.string().min(1),
  windowTime: z.string().min(1),
  status: WaveStatusSchema,
  ordersCount: z.number().int().nonnegative(),
  minBatch: z.literal(3),
  targetBatch: z.literal(4.5),
  restaurantIds: z.array(z.string()),
  cubbyAssignments: z.record(z.string(), z.string()),
});
export type WaveOrder = z.infer<typeof WaveOrderSchema>;

export const SquadMemberUpiStatusSchema = z.enum(["PENDING", "PAID"]);
export type SquadMemberUpiStatus = z.infer<typeof SquadMemberUpiStatusSchema>;

export const SquadSplitMemberSchema = z.object({
  userId: z.string().min(1),
  name: z.string().min(1),
  items: z.array(z.string()),
  shareInr: z.number().nonnegative(),
  upiStatus: SquadMemberUpiStatusSchema,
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

export const MessSkipStatusSchema = z.enum(["CREDITED", "REDEEMED"]);
export type MessSkipStatus = z.infer<typeof MessSkipStatusSchema>;

export const MessSkipCreditSchema = z.object({
  studentId: z.string().min(1),
  hostelId: z.string().min(1),
  mealSlot: z.string().min(1),
  skippedAt: z.string().min(1),
  messSavedInr: z.literal(65),
  contractorGainInr: z.literal(35),
  studentCreditInr: z.literal(45),
  status: MessSkipStatusSchema,
});
export type MessSkipCredit = z.infer<typeof MessSkipCreditSchema>;

export const DineCashBalanceSchema = z.object({
  studentId: z.string().min(1),
  name: z.string().min(1),
  hostelId: z.string().min(1),
  balanceInr: z.number().nonnegative(),
  ordersCompleted: z.number().int().nonnegative(),
});
export type DineCashBalance = z.infer<typeof DineCashBalanceSchema>;

export const McpServerNameSchema = z.enum(["food", "im", "dineout", "scenes"]);
export type McpServerName = z.infer<typeof McpServerNameSchema>;

export const SWIGGY_MCP_ENDPOINTS: Record<McpServerName, string> = {
  food: "https://mcp.swiggy.com/food",
  im: "https://mcp.swiggy.com/im",
  dineout: "https://mcp.swiggy.com/dineout",
  scenes: "https://mcp.swiggy.com/scenes",
};

export const SWIGGY_MCP_UPSTREAM_TOOL_COUNTS: Record<McpServerName, number> = {
  food: 20,
  im: 16,
  dineout: 11,
  scenes: 15,
};

export const SWIGGY_MCP_SERVER_LABELS: Record<McpServerName, string> = {
  food: "Food",
  im: "Instamart",
  dineout: "Dineout",
  scenes: "Scenes",
};

// ---------------------------------------------------------------------------
// Phase 3 UI Companion Interfaces
// ---------------------------------------------------------------------------

export type FeedFilter = "ALL" | "99_STORE" | "EAT_RIGHT" | "INSTAMART";
export type MealSlot = "BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER";

export interface CatalogFoodItem {
  itemId: string;
  restaurantId: string;
  restaurantName: string;
  clusterLabel: string;
  name: string;
  description: string;
  priceInr: number;
  isVeg: boolean;
  calories: number;
  proteinG: number;
  eatRightScore: number;
  prepTimeMinutes: number;
  is99Store: boolean;
  tags: Array<"99_STORE" | "EAT_RIGHT" | "HIGH_PROTEIN" | "LATE_NIGHT">;
  imageUrl: string;
}

export interface InstamartNightDropItem {
  skuId: string;
  name: string;
  packSize: string;
  category: "BUNDLE" | "DRINKS" | "SNACKS" | "DAIRY" | "NOODLES";
  priceInr: number;
  mrpInr: number;
  proteinG?: number;
  calories?: number;
  isBundle: boolean;
  bundleSummary?: string;
  imageUrl: string;
}

export interface CartFoodEntry {
  item: CatalogFoodItem;
  quantity: number;
}

export interface CartInstamartEntry {
  sku: InstamartNightDropItem;
  quantity: number;
}

export interface McpToolTrace {
  traceId: string;
  server: McpServerName;
  toolName: string;
  status: "OK" | "FALLBACK";
  latencyMs: number;
  args: Record<string, unknown>;
  resultPreview: Record<string, unknown>;
}

export interface CopilotMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestampLabel: string;
  toolTraces?: McpToolTrace[];
  mode?: SwiggyMcpMode | "mock-fallback";
  suggestedAction?: {
    label: string;
    href: string;
  };
}

export type CubbyStatus = "AVAILABLE" | "ASSIGNED" | "DROPPED" | "UNLOCKED";

export interface RackCubby {
  cubbyId: string;
  row: number;
  col: string;
  status: CubbyStatus;
  waveId: string | null;
  studentLabel: string | null;
  sealToken: string | null;
  otp: string | null;
  tamperSealVerified: boolean;
  dropPhotoUrl: string | null;
  droppedAtLabel: string | null;
  unlockedAt: string | null;
}

export interface ArenaLeaderboardRow {
  id: string;
  rank: number;
  name: string;
  subtitle: string;
  eatRightScore: number;
  batchMultiplier: number;
  streakWaves: number;
  savingsInr: number;
  isCurrentUserOrHostel?: boolean;
}

export interface DineCashOffer {
  offerId: string;
  server: "dineout" | "scenes";
  title: string;
  venue: string;
  subtitle: string;
  costInr: number;
  valueLabel: string;
  windowLabel: string;
  tag: string;
}

export interface RedeemedVoucher {
  voucherId: string;
  offerId: string;
  server: "dineout" | "scenes";
  title: string;
  venue: string;
  code: string;
  costInr: number;
  redeemedAt: string;
}

// ---------------------------------------------------------------------------
// Exact integer-paise arithmetic helpers (prevents IEEE-754 float drift)
// ---------------------------------------------------------------------------

export function toPaise(inr: number): number {
  return Math.round(inr * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function roundInr(inr: number): number {
  return fromPaise(toPaise(inr));
}

export function splitPaiseEvenly(totalPaise: number, count: number): number[] {
  if (count <= 0) {
    throw new Error("count must be positive");
  }
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise - base * count;
  return Array.from({ length: count }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

export function formatInr(amount: number, opts?: { alwaysShowDecimals?: boolean }): string {
  const rounded = roundInr(amount);
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.001;
  if (!opts?.alwaysShowDecimals && isWhole) {
    return `₹${Math.round(rounded)}`;
  }
  return `₹${rounded.toFixed(2)}`;
}
