export type McpServerName = "food" | "im" | "dineout" | "scenes";

export interface McpServerMeta {
  server: McpServerName;
  defaultUrl: string;
  transport: "streamable-http";
  auth: "oauth2.1-pkce";
  upstreamToolCount: number;
  orchestratedTools: string[];
}

export const SWIGGY_MCP_CATALOG: Record<McpServerName, McpServerMeta> = {
  food: {
    server: "food",
    defaultUrl: "https://mcp.swiggy.com/food",
    transport: "streamable-http",
    auth: "oauth2.1-pkce",
    upstreamToolCount: 20,
    orchestratedTools: [
      "get_addresses",
      "create_address",
      "search_restaurants",
      "get_restaurant_menu",
      "search_menu",
      "update_food_cart",
      "fetch_food_coupons",
      "apply_food_coupon",
      "get_food_cart",
      "get_payment_options",
      "place_food_order",
      "check_payment_status",
      "confirm_order",
      "track_food_order",
    ],
  },
  im: {
    server: "im",
    defaultUrl: "https://mcp.swiggy.com/im",
    transport: "streamable-http",
    auth: "oauth2.1-pkce",
    upstreamToolCount: 16,
    orchestratedTools: [
      "your_go_to_items",
      "search_products",
      "update_cart",
      "get_cart",
    ],
  },
  dineout: {
    server: "dineout",
    defaultUrl: "https://mcp.swiggy.com/dineout",
    transport: "streamable-http",
    auth: "oauth2.1-pkce",
    upstreamToolCount: 11,
    orchestratedTools: [
      "search_restaurants_dineout",
      "get_restaurant_details",
      "get_available_slots",
      "book_table",
      "get_booking_status",
    ],
  },
  scenes: {
    server: "scenes",
    defaultUrl: "https://mcp.swiggy.com/scenes",
    transport: "streamable-http",
    auth: "oauth2.1-pkce",
    upstreamToolCount: 15,
    orchestratedTools: [
      "get_saved_locations",
      "discover_events",
      "get_event_details",
      "list_event_shows",
      "create_event_cart",
    ],
  },
};
