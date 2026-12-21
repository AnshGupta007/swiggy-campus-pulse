import type { McpOrchConfig } from "../config.js";
import type { McpServerName } from "./catalog.js";
import { MockSwiggyMcpBackends } from "./mock-backends.js";
import type { OAuthPkceManager } from "./oauth-pkce.js";
import { StreamableHttpMcpClient } from "./streamable-http.js";
import type {
  BookTableInput,
  BookingStatusResult,
  ConfirmOrderResult,
  CreateEventCartInput,
  DineoutRestaurant,
  DineoutRestaurantDetails,
  DineoutSlot,
  EventCartResult,
  FoodAddress,
  FoodCart,
  FoodCartLineInput,
  FoodCoupon,
  FoodMenuItem,
  FoodRestaurantSummary,
  InstamartCart,
  InstamartCartItemInput,
  InstamartProduct,
  McpCallTrace,
  PaymentOption,
  PaymentStatusResult,
  PlaceFoodOrderResult,
  SceneEventDetails,
  SceneEventSummary,
  SceneLocation,
  SceneShow,
  TrackFoodOrderResult,
} from "./types.js";

/**
 * Unified 4-Server Swiggy MCP Adapter supporting SWIGGY_MCP_MODE=mock|live.
 * - mock: stateful in-memory deterministic handlers matching Swiggy MCP rules.
 * - live: Streamable HTTP JSON-RPC 2.0 calls with OAuth 2.1 PKCE Bearer token.
 */
export class SwiggyMcpAdapter {
  readonly mode: "mock" | "live";
  readonly mock: MockSwiggyMcpBackends;
  private readonly clients: Record<McpServerName, StreamableHttpMcpClient>;
  private readonly traces: McpCallTrace[] = [];
  private readonly maxTraces = 200;

  constructor(config: McpOrchConfig, oauth: OAuthPkceManager) {
    this.mode = config.mode;
    this.mock = new MockSwiggyMcpBackends();
    this.clients = {
      food: new StreamableHttpMcpClient("food", config.mcpUrls.food, oauth, config.mcpTimeoutMs),
      im: new StreamableHttpMcpClient("im", config.mcpUrls.im, oauth, config.mcpTimeoutMs),
      dineout: new StreamableHttpMcpClient("dineout", config.mcpUrls.dineout, oauth, config.mcpTimeoutMs),
      scenes: new StreamableHttpMcpClient("scenes", config.mcpUrls.scenes, oauth, config.mcpTimeoutMs),
    };
  }

  private async run<T>(
    server: McpServerName,
    tool: string,
    args: Record<string, unknown>,
    mockFn: () => T,
    summaryFn?: (result: T) => string
  ): Promise<T> {
    const start = Date.now();
    try {
      const result =
        this.mode === "mock"
          ? mockFn()
          : await this.clients[server].callTool<T>(tool, args);
      this.recordTrace({
        server,
        tool,
        mode: this.mode,
        durationMs: Date.now() - start,
        ok: true,
        timestamp: new Date().toISOString(),
        summary: summaryFn?.(result),
      });
      return result;
    } catch (err) {
      this.recordTrace({
        server,
        tool,
        mode: this.mode,
        durationMs: Date.now() - start,
        ok: false,
        timestamp: new Date().toISOString(),
        summary: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  private recordTrace(trace: McpCallTrace): void {
    this.traces.push(trace);
    if (this.traces.length > this.maxTraces) {
      this.traces.splice(0, this.traces.length - this.maxTraces);
    }
  }

  getRecentTraces(limit = 50): McpCallTrace[] {
    const safeLimit = Number.isFinite(limit) ? Math.min(this.maxTraces, Math.max(1, Math.floor(limit))) : 50;
    return this.traces.slice(-safeLimit);
  }

  // =========================================================================
  // Food Server (https://mcp.swiggy.com/food) — 14 orchestrated tools
  // =========================================================================
  readonly food = {
    get_addresses: () =>
      this.run<FoodAddress[]>(
        "food",
        "get_addresses",
        {},
        () => this.mock.foodGetAddresses(),
        (r) => `${r.length} addresses`
      ),

    create_address: (input: { label: string; addressLine: string; siteId?: string; lat: number; lng: number }) =>
      this.run<FoodAddress>(
        "food",
        "create_address",
        { ...input },
        () => this.mock.foodCreateAddress(input),
        (r) => `created ${r.addressId}`
      ),

    search_restaurants: (input: { query?: string; lat?: number; lng?: number } = {}) =>
      this.run<FoodRestaurantSummary[]>(
        "food",
        "search_restaurants",
        { ...input, availabilityStatus: "OPEN" },
        () => this.mock.foodSearchRestaurants(input.query),
        (r) => `${r.length} OPEN restaurants`
      ).then((restaurants) => restaurants.filter((r) => r.availabilityStatus === "OPEN")),

    get_restaurant_menu: (input: { restaurantId: string }) =>
      this.run<FoodMenuItem[]>(
        "food",
        "get_restaurant_menu",
        { ...input },
        () => this.mock.foodGetRestaurantMenu(input.restaurantId),
        (r) => `${r.length} items`
      ),

    search_menu: (input: { query: string; restaurantId?: string }) =>
      this.run<FoodMenuItem[]>(
        "food",
        "search_menu",
        { ...input },
        () => this.mock.foodSearchMenu(input.query, input.restaurantId),
        (r) => `${r.length} menu hits for "${input.query}"`
      ),

    update_food_cart: (input: { cartId: string; addressId: string; items: FoodCartLineInput[] }) =>
      this.run<FoodCart>(
        "food",
        "update_food_cart",
        { ...input },
        () => this.mock.foodUpdateCart(input.cartId, input.addressId, input.items),
        (r) => `${r.items.length} lines, subtotal Rs ${r.subtotalInr}`
      ),

    fetch_food_coupons: (input: { cartId?: string } = {}) =>
      this.run<FoodCoupon[]>(
        "food",
        "fetch_food_coupons",
        { ...input },
        () => this.mock.foodFetchCoupons(input.cartId),
        (r) => `${r.length} coupons`
      ),

    apply_food_coupon: (input: { cartId: string; couponCode: string }) =>
      this.run<FoodCart>(
        "food",
        "apply_food_coupon",
        { ...input },
        () => this.mock.foodApplyCoupon(input.cartId, input.couponCode),
        (r) => `applied ${r.appliedCoupon} (-Rs ${r.couponDiscountInr})`
      ),

    get_food_cart: (input: { cartId: string }) =>
      this.run<FoodCart>(
        "food",
        "get_food_cart",
        { ...input },
        () => this.mock.foodGetCart(input.cartId),
        (r) => `Rs ${r.discountedSubtotalInr} net`
      ),

    get_payment_options: (input: { cartId?: string } = {}) =>
      this.run<PaymentOption[]>(
        "food",
        "get_payment_options",
        { ...input },
        () => this.mock.foodGetPaymentOptions(),
        (r) => `${r.length} intent/QR options`
      ),

    place_food_order: (input: {
      cartId: string;
      addressId: string;
      amountInr: number;
      paymentMethod: "UPI_INTENT" | "UPI_QR";
      intentApp?: string;
      simulatePendingPayment?: boolean;
      confirmAfterPolls?: number;
    }) =>
      this.run<PlaceFoodOrderResult>(
        "food",
        "place_food_order",
        {
          cartId: input.cartId,
          addressId: input.addressId,
          amountInr: input.amountInr,
          paymentMethod: input.paymentMethod,
          intentApp: input.intentApp,
        },
        () => this.mock.foodPlaceOrder(input),
        (r) => `${r.orderId} -> ${r.status}`
      ),

    check_payment_status: (input: { paasId: string }) =>
      this.run<PaymentStatusResult>(
        "food",
        "check_payment_status",
        { ...input },
        () => this.mock.foodCheckPaymentStatus(input.paasId),
        (r) => `${r.paasId} -> ${r.status}`
      ),

    confirm_order: (input: { orderId: string; addressId: string; lat: number; lng: number }) =>
      this.run<ConfirmOrderResult>(
        "food",
        "confirm_order",
        { ...input },
        () => this.mock.foodConfirmOrder(input),
        (r) => `${r.orderId} -> ${r.status}${r.idempotentReplay ? " (replay)" : ""}`
      ),

    track_food_order: (input: { orderId: string }) =>
      this.run<TrackFoodOrderResult>(
        "food",
        "track_food_order",
        { ...input },
        () => this.mock.foodTrackOrder(input.orderId),
        (r) => `${r.status} (${r.etaMinutes}m)`
      ),
  };

  // =========================================================================
  // Instamart Server (https://mcp.swiggy.com/im) — 4 orchestrated tools
  // =========================================================================
  readonly im = {
    your_go_to_items: () =>
      this.run<InstamartProduct[]>(
        "im",
        "your_go_to_items",
        {},
        () => this.mock.imYourGoToItems(),
        (r) => `${r.length} go-to SKUs`
      ),

    search_products: (input: { query: string }) =>
      this.run<InstamartProduct[]>(
        "im",
        "search_products",
        { ...input },
        () => this.mock.imSearchProducts(input.query),
        (r) => `${r.length} SKUs for "${input.query}"`
      ),

    update_cart: (input: { cartId: string; addressId: string; items: InstamartCartItemInput[] }) =>
      this.run<InstamartCart>(
        "im",
        "update_cart",
        { ...input },
        () => this.mock.imUpdateCart(input.cartId, input.addressId, input.items),
        (r) => `${r.items.length} serviceable lines, Rs ${r.subtotalInr}`
      ),

    get_cart: (input: { cartId: string }) =>
      this.run<InstamartCart>(
        "im",
        "get_cart",
        { ...input },
        () => this.mock.imGetCart(input.cartId),
        (r) => `Rs ${r.subtotalInr}, minOk=${r.minCartSatisfied}, unsvc=${r.unserviceableItems.length}`
      ),
  };

  // =========================================================================
  // Dineout Server (https://mcp.swiggy.com/dineout) — 5 orchestrated tools
  // =========================================================================
  readonly dineout = {
    search_restaurants_dineout: (input: { query?: string; lat?: number; lng?: number } = {}) =>
      this.run<DineoutRestaurant[]>(
        "dineout",
        "search_restaurants_dineout",
        { ...input },
        () => this.mock.dineoutSearchRestaurants(input.query),
        (r) => `${r.length} dineout venues`
      ),

    get_restaurant_details: (input: { restaurantId: string }) =>
      this.run<DineoutRestaurantDetails>(
        "dineout",
        "get_restaurant_details",
        { ...input },
        () => this.mock.dineoutGetRestaurantDetails(input.restaurantId),
        (r) => `${r.name}`
      ),

    get_available_slots: (input: { restaurantId: string; day?: string }) =>
      this.run<DineoutSlot[]>(
        "dineout",
        "get_available_slots",
        { ...input },
        () => this.mock.dineoutGetAvailableSlots(input.restaurantId, input.day),
        (r) => `${r.length} open slots`
      ),

    book_table: (input: BookTableInput) =>
      this.run<BookingStatusResult>(
        "dineout",
        "book_table",
        { ...input },
        () => this.mock.dineoutBookTable(input),
        (r) => `booked ${r.orderId}`
      ),

    get_booking_status: (input: { orderId: string }) =>
      this.run<BookingStatusResult>(
        "dineout",
        "get_booking_status",
        { ...input },
        () => this.mock.dineoutGetBookingStatus(input.orderId),
        (r) => `${r.orderId} -> ${r.status}`
      ),
  };

  // =========================================================================
  // Scenes Server (https://mcp.swiggy.com/scenes) — 5 orchestrated tools
  // =========================================================================
  readonly scenes = {
    get_saved_locations: () =>
      this.run<SceneLocation[]>(
        "scenes",
        "get_saved_locations",
        {},
        () => this.mock.scenesGetSavedLocations(),
        (r) => `${r.length} locations`
      ),

    discover_events: (input: { query?: string; day?: string; lat?: number; lng?: number } = {}) =>
      this.run<SceneEventSummary[]>(
        "scenes",
        "discover_events",
        { ...input },
        () => this.mock.scenesDiscoverEvents(input.query, input.day),
        (r) => `${r.length} events`
      ),

    get_event_details: (input: { eventId: string }) =>
      this.run<SceneEventDetails>(
        "scenes",
        "get_event_details",
        { ...input },
        () => this.mock.scenesGetEventDetails(input.eventId),
        (r) => r.title
      ),

    list_event_shows: (input: { eventId: string; day?: string }) =>
      this.run<SceneShow[]>(
        "scenes",
        "list_event_shows",
        { ...input },
        () => this.mock.scenesListEventShows(input.eventId, input.day),
        (r) => `${r.length} shows`
      ),

    create_event_cart: (input: CreateEventCartInput) =>
      this.run<EventCartResult>(
        "scenes",
        "create_event_cart",
        { ...input },
        () => this.mock.scenesCreateEventCart(input),
        (r) => `${r.cartKey} (${r.checkoutMode}, unix=${r.showTime})`
      ),
  };
}
