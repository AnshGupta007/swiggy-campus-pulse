import type { McpServerName } from "./catalog.js";

export interface McpCallTrace {
  server: McpServerName;
  tool: string;
  mode: "mock" | "live";
  durationMs: number;
  ok: boolean;
  timestamp: string;
  summary?: string;
}

// ---------------------------------------------------------------------------
// Food MCP Server Types
// ---------------------------------------------------------------------------

export interface FoodAddress {
  addressId: string;
  label: string;
  addressLine: string;
  siteId?: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface FoodRestaurantSummary {
  restaurantId: string;
  name: string;
  cuisines: string[];
  rating: number;
  etaMinutes: number;
  availabilityStatus: "OPEN" | "CLOSED";
  isEatRightPartner: boolean;
  distanceKm: number;
}

export interface FoodMenuItem {
  itemId: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  priceInr: number;
  category: string;
  isVeg: boolean;
  eatRightScore: number;
  inStock: boolean;
}

export interface FoodCartLineInput {
  itemId: string;
  restaurantId: string;
  quantity: number;
}

export interface FoodCartLine {
  itemId: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  quantity: number;
  unitPriceInr: number;
  lineTotalInr: number;
}

export interface FoodCoupon {
  code: string;
  description: string;
  discountPercent: number;
  maxDiscountInr: number;
  flatDiscountInr: number;
  minCartInr: number;
  waveOnly: boolean;
}

export interface FoodCart {
  cartId: string;
  addressId: string;
  items: FoodCartLine[];
  subtotalInr: number;
  appliedCoupon: string | null;
  couponDiscountInr: number;
  discountedSubtotalInr: number;
  foodGstInr: number;
}

export interface PaymentOption {
  method: "UPI_INTENT" | "UPI_QR" | "SWIGGY_MONEY";
  label: string;
  intentApp?: string;
  available: boolean;
  requiresRawVpa: false;
}

export interface PlaceFoodOrderResult {
  orderId: string;
  paasId: string;
  status: "PENDING_PAYMENT";
  amountInr: number;
  paymentMethod: "UPI_INTENT" | "UPI_QR";
  upiIntentUri?: string;
  qrPayload?: string;
  createdAt: string;
}

export interface PaymentStatusResult {
  paasId: string;
  orderId: string;
  status: "PENDING_PAYMENT" | "SUCCESS" | "FAILED";
  npciRef?: string;
  checkedAt: string;
}

export interface ConfirmOrderResult {
  orderId: string;
  status: "PLACED";
  addressId: string;
  lat: number;
  lng: number;
  confirmedAt: string;
  idempotentReplay: boolean;
  trackingEtaMinutes: number;
}

export interface TrackFoodOrderResult {
  orderId: string;
  status: "PLACED" | "PREPARING" | "PICKED_UP" | "RACK_DROPPED";
  etaMinutes: number;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Instamart MCP Server Types
// ---------------------------------------------------------------------------

export interface InstamartProduct {
  spinId: string;
  skuId: string;
  name: string;
  brand: string;
  packSize: string;
  mrpInr: number;
  priceInr: number;
  serviceable: boolean;
  inStock: boolean;
  isGoTo: boolean;
}

export interface InstamartCartItemInput {
  spinId: string;
  skuId: string;
  quantity: number;
}

export interface InstamartCartLine {
  spinId: string;
  skuId: string;
  name: string;
  packSize: string;
  quantity: number;
  unitPriceInr: number;
  lineTotalInr: number;
  serviceable: boolean;
}

export interface InstamartUnserviceableItem {
  spinId: string;
  skuId: string;
  name: string;
  reason: string;
}

export interface InstamartCart {
  cartId: string;
  addressId: string;
  items: InstamartCartLine[];
  subtotalInr: number;
  minCartThresholdInr: number;
  minCartSatisfied: boolean;
  shortfallInr: number;
  unserviceableItems: InstamartUnserviceableItem[];
  version: number;
}

// ---------------------------------------------------------------------------
// Dineout MCP Server Types
// ---------------------------------------------------------------------------

export interface DineoutSlot {
  slotId: string;
  day: string;
  timeLabel: string;
  reservationTime: string;
  dealItemId: string;
  dealLabel: string;
  discountPercent: number;
  seatsLeft: number;
}

export interface DineoutRestaurant {
  restaurantId: string;
  name: string;
  area: string;
  cuisines: string[];
  rating: number;
  costForOneInr: number;
  latitude: number;
  longitude: number;
  dineCashEligible: boolean;
}

export interface DineoutRestaurantDetails extends DineoutRestaurant {
  slots: DineoutSlot[];
}

export interface BookTableInput {
  restaurantId: string;
  slotId: string;
  itemId?: string;
  reservationTime: string;
  guestCount: number;
  latitude: number;
  longitude: number;
}

export interface BookingStatusResult {
  orderId: string;
  restaurantId: string;
  restaurantName: string;
  slotId: string;
  reservationTime: string;
  guestCount: number;
  status: "CONFIRMED" | "PENDING";
  dealItemId?: string;
  bookedAt: string;
}

// ---------------------------------------------------------------------------
// Scenes MCP Server Types
// ---------------------------------------------------------------------------

export interface SceneLocation {
  locationId: string;
  city: string;
  area: string;
  latitude: number;
  longitude: number;
}

export interface SceneEventSummary {
  eventId: string;
  title: string;
  category: string;
  day: string;
  venueId: string;
  venueName: string;
  area: string;
  startingPriceInr: number;
}

export interface SceneShow {
  showId: string;
  venueId: string;
  venueName: string;
  day: string;
  displayTime: string;
  /** Raw upstream Unix seconds timestamp — pass verbatim to create_event_cart. */
  show_time_unix: number;
  ticketId: string;
  ticketTier: string;
  pricePerTicketInr: number;
  checkoutMode: "FREE" | "UPI" | "UNAVAILABLE";
  availableTickets: number;
}

export interface SceneEventDetails extends SceneEventSummary {
  description: string;
  latitude: number;
  longitude: number;
  durationMinutes: number;
}

export interface CreateEventCartInput {
  venueId: string;
  showId: string;
  ticketId: string;
  /** Verbatim show_time_unix integer from list_event_shows. */
  showTime: number;
  guestCount: number;
  latitude: number;
  longitude: number;
}

export interface EventCartResult {
  cartKey: string;
  venueId: string;
  showId: string;
  ticketId: string;
  showTime: number;
  guestCount: number;
  unitPriceInr: number;
  totalAmountInr: number;
  checkoutMode: "FREE" | "UPI" | "UNAVAILABLE";
  showTimeUnixVerbatim: boolean;
}
