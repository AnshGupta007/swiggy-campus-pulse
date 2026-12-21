import { randomUUID } from "node:crypto";
import { PRICING_RULES } from "@campus-pulse/contracts";
import { OrchError } from "../errors.js";
import {
  MOCK_DINEOUT_RESTAURANTS,
  MOCK_FOOD_ADDRESSES,
  MOCK_FOOD_COUPONS,
  MOCK_FOOD_RESTAURANTS,
  MOCK_INSTAMART_PRODUCTS,
  MOCK_SCENE_EVENTS,
  MOCK_SCENE_LOCATIONS,
  type FoodAddressFixture,
} from "../fixtures/mcp-fixtures.js";
import { fromPaise, percentOfPaise, roundInr, toPaise } from "../money.js";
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
  FoodCartLine,
  FoodCartLineInput,
  FoodCoupon,
  FoodMenuItem,
  FoodRestaurantSummary,
  InstamartCart,
  InstamartCartItemInput,
  InstamartCartLine,
  InstamartProduct,
  InstamartUnserviceableItem,
  PaymentOption,
  PaymentStatusResult,
  PlaceFoodOrderResult,
  SceneEventDetails,
  SceneEventSummary,
  SceneLocation,
  SceneShow,
  TrackFoodOrderResult,
} from "./types.js";

interface MockFoodOrderRecord {
  orderId: string;
  paasId: string;
  status: "PENDING_PAYMENT" | "PLACED" | "FAILED";
  amountInr: number;
  paymentMethod: "UPI_INTENT" | "UPI_QR";
  pollCount: number;
  confirmAfterPolls: number;
  forcePending: boolean;
  confirmed?: ConfirmOrderResult;
  createdAt: string;
  npciRef?: string;
}

/**
 * Deterministic stateful mock backends for all 4 Swiggy MCP servers.
 * Mirrors upstream Swiggy MCP rules closely so offline integration tests validate real invariants.
 */
export class MockSwiggyMcpBackends {
  private readonly addresses: FoodAddressFixture[] = MOCK_FOOD_ADDRESSES.map((a) => ({ ...a }));
  private readonly foodCarts = new Map<string, { addressId: string; lines: FoodCartLineInput[]; couponCode: string | null }>();
  private readonly imCarts = new Map<string, { addressId: string; lines: InstamartCartItemInput[]; version: number }>();
  private readonly foodOrders = new Map<string, MockFoodOrderRecord>();
  private readonly paasToOrder = new Map<string, string>();
  private readonly dineoutBookings = new Map<string, BookingStatusResult>();
  private readonly sceneCarts = new Map<string, EventCartResult>();
  private orderCounter = 0;

  // Counters exposed for verification tests (e.g., unpaid member must leave placeFoodOrderCalls === 0).
  readonly counters = {
    placeFoodOrderCalls: 0,
    confirmOrderCalls: 0,
    confirmOrderUpstreamExecutions: 0,
    bookTableCalls: 0,
    createEventCartCalls: 0,
  };

  // =========================================================================
  // Food Server (14 orchestrated tools)
  // =========================================================================

  foodGetAddresses(): FoodAddress[] {
    return this.addresses.map((a) => ({ ...a }));
  }

  foodCreateAddress(input: {
    label: string;
    addressLine: string;
    siteId?: string;
    lat: number;
    lng: number;
  }): FoodAddress {
    const address: FoodAddressFixture = {
      addressId: `ADDR-${randomUUID().slice(0, 8).toUpperCase()}`,
      label: input.label,
      addressLine: input.addressLine,
      siteId: input.siteId ?? "SITE-CUSTOM",
      lat: input.lat,
      lng: input.lng,
      isDefault: this.addresses.length === 0,
    };
    this.addresses.push(address);
    return { ...address };
  }

  /** Strictly filters to availabilityStatus === "OPEN" matching Swiggy Food MCP discovery rules. */
  foodSearchRestaurants(query?: string): FoodRestaurantSummary[] {
    const q = (query ?? "").trim().toLowerCase();
    return MOCK_FOOD_RESTAURANTS.filter((r) => r.availabilityStatus === "OPEN")
      .filter((r) => {
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.cuisines.some((c) => c.toLowerCase().includes(q)) ||
          r.menu.some((m) => m.name.toLowerCase().includes(q) || m.keywords.some((k) => k.includes(q)))
        );
      })
      .map((r) => ({
        restaurantId: r.restaurantId,
        name: r.name,
        cuisines: [...r.cuisines],
        rating: r.rating,
        etaMinutes: r.etaMinutes,
        availabilityStatus: r.availabilityStatus,
        isEatRightPartner: r.isEatRightPartner,
        distanceKm: r.distanceKm,
      }));
  }

  foodGetRestaurantMenu(restaurantId: string): FoodMenuItem[] {
    const rest = MOCK_FOOD_RESTAURANTS.find(
      (r) => r.restaurantId === restaurantId && r.availabilityStatus === "OPEN"
    );
    if (!rest) {
      throw new OrchError(404, "RESTAURANT_UNAVAILABLE", `Restaurant '${restaurantId}' not found or CLOSED.`);
    }
    return rest.menu.map(({ keywords: _kw, ...item }) => ({ ...item }));
  }

  foodSearchMenu(query: string, restaurantId?: string): FoodMenuItem[] {
    const q = query.trim().toLowerCase();
    const matches: FoodMenuItem[] = [];
    for (const rest of MOCK_FOOD_RESTAURANTS) {
      if (rest.availabilityStatus !== "OPEN") continue;
      if (restaurantId && rest.restaurantId !== restaurantId) continue;
      for (const item of rest.menu) {
        if (
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.keywords.some((kw) => q.includes(kw) || kw.includes(q))
        ) {
          const { keywords: _kw, ...clean } = item;
          matches.push({ ...clean });
        }
      }
    }
    return matches;
  }

  /** Replaces the full desired array of items (matching Swiggy MCP update_food_cart semantics). */
  foodUpdateCart(cartId: string, addressId: string, items: FoodCartLineInput[]): FoodCart {
    const existing = this.foodCarts.get(cartId);
    this.foodCarts.set(cartId, {
      addressId,
      lines: items.map((i) => ({ ...i })),
      couponCode: existing?.couponCode ?? null,
    });
    return this.foodGetCart(cartId);
  }

  foodFetchCoupons(cartId?: string): FoodCoupon[] {
    const subtotalInr = cartId ? this.foodGetCart(cartId).subtotalInr : 0;
    return MOCK_FOOD_COUPONS.filter((c) => !cartId || subtotalInr >= c.minCartInr).map((c) => ({ ...c }));
  }

  foodApplyCoupon(cartId: string, couponCode: string): FoodCart {
    const state = this.foodCarts.get(cartId);
    if (!state) {
      throw new OrchError(404, "FOOD_CART_NOT_FOUND", `Food cart '${cartId}' not found.`);
    }
    const coupon = MOCK_FOOD_COUPONS.find((c) => c.code.toUpperCase() === couponCode.toUpperCase());
    if (!coupon) {
      throw new OrchError(400, "COUPON_INVALID", `Coupon '${couponCode}' is not valid.`);
    }
    const current = this.foodGetCart(cartId);
    if (current.subtotalInr < coupon.minCartInr) {
      throw new OrchError(
        400,
        "COUPON_MIN_CART_NOT_MET",
        `Coupon '${coupon.code}' requires minimum food cart of Rs ${coupon.minCartInr}.`
      );
    }
    state.couponCode = coupon.code;
    return this.foodGetCart(cartId);
  }

  foodGetCart(cartId: string): FoodCart {
    const state = this.foodCarts.get(cartId) ?? {
      addressId: this.addresses[0]?.addressId ?? "ADDR-RACK-B-01",
      lines: [],
      couponCode: null,
    };

    const items: FoodCartLine[] = [];
    let subtotalPaise = 0;

    for (const line of state.lines) {
      const rest = MOCK_FOOD_RESTAURANTS.find(
        (r) => r.restaurantId === line.restaurantId && r.availabilityStatus === "OPEN"
      );
      const menuItem = rest?.menu.find((m) => m.itemId === line.itemId);
      if (!menuItem) {
        throw new OrchError(400, "MENU_ITEM_UNAVAILABLE", `Item '${line.itemId}' unavailable or restaurant CLOSED.`);
      }
      const unitPaise = toPaise(menuItem.priceInr);
      const linePaise = unitPaise * line.quantity;
      subtotalPaise += linePaise;
      items.push({
        itemId: menuItem.itemId,
        restaurantId: menuItem.restaurantId,
        restaurantName: menuItem.restaurantName,
        name: menuItem.name,
        quantity: line.quantity,
        unitPriceInr: menuItem.priceInr,
        lineTotalInr: fromPaise(linePaise),
      });
    }

    let couponDiscountPaise = 0;
    let appliedCoupon: string | null = null;
    if (state.couponCode) {
      const coupon = MOCK_FOOD_COUPONS.find((c) => c.code === state.couponCode);
      if (coupon && fromPaise(subtotalPaise) >= coupon.minCartInr) {
        appliedCoupon = coupon.code;
        if (coupon.discountPercent > 0) {
          const pctDiscount = percentOfPaise(subtotalPaise, coupon.discountPercent / 100);
          couponDiscountPaise = Math.min(pctDiscount, toPaise(coupon.maxDiscountInr));
        } else {
          couponDiscountPaise = Math.min(toPaise(coupon.flatDiscountInr), subtotalPaise);
        }
      }
    }

    const discountedPaise = Math.max(0, subtotalPaise - couponDiscountPaise);
    const foodGstPaise = percentOfPaise(discountedPaise, PRICING_RULES.deliveryGstRate);

    return {
      cartId,
      addressId: state.addressId,
      items,
      subtotalInr: fromPaise(subtotalPaise),
      appliedCoupon,
      couponDiscountInr: fromPaise(couponDiscountPaise),
      discountedSubtotalInr: fromPaise(discountedPaise),
      foodGstInr: fromPaise(foodGstPaise),
    };
  }

  foodGetPaymentOptions(): PaymentOption[] {
    return [
      {
        method: "UPI_INTENT",
        label: "Google Pay / PhonePe / Paytm (UPI Intent)",
        intentApp: "gpay",
        available: true,
        requiresRawVpa: false,
      },
      {
        method: "UPI_QR",
        label: "Scan Dynamic UPI QR",
        available: true,
        requiresRawVpa: false,
      },
      {
        method: "SWIGGY_MONEY",
        label: "Swiggy Money / CampusCredit",
        available: true,
        requiresRawVpa: false,
      },
    ];
  }

  foodPlaceOrder(input: {
    cartId?: string;
    amountInr: number;
    paymentMethod: "UPI_INTENT" | "UPI_QR";
    intentApp?: string;
    simulatePendingPayment?: boolean;
    confirmAfterPolls?: number;
  }): PlaceFoodOrderResult {
    if (input.cartId) {
      for (const existing of this.foodOrders.values()) {
        if ((existing as { cartId?: string }).cartId === input.cartId) {
          throw new OrchError(
            409,
            "CART_ALREADY_ORDERED",
            `Food cart '${input.cartId}' has already been submitted as order '${existing.orderId}'.`
          );
        }
      }
    }
    this.counters.placeFoodOrderCalls += 1;
    this.orderCounter += 1;
    const suffix = String(this.orderCounter).padStart(4, "0");
    const orderId = `SWG-ORD-${suffix}`;
    const paasId = `PAAS-${suffix}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const createdAt = new Date().toISOString();

    this.foodOrders.set(orderId, {
      orderId,
      paasId,
      status: "PENDING_PAYMENT",
      amountInr: roundInr(input.amountInr),
      paymentMethod: input.paymentMethod,
      pollCount: 0,
      confirmAfterPolls: input.confirmAfterPolls ?? 1,
      forcePending: Boolean(input.simulatePendingPayment),
      createdAt,
    });
    this.paasToOrder.set(paasId, orderId);

    return {
      orderId,
      paasId,
      status: "PENDING_PAYMENT",
      amountInr: roundInr(input.amountInr),
      paymentMethod: input.paymentMethod,
      upiIntentUri:
        input.paymentMethod === "UPI_INTENT"
          ? `upi://pay?pa=swiggy.campuspulse@axis&pn=SwiggyCampusPulse&am=${roundInr(input.amountInr).toFixed(2)}&tr=${paasId}`
          : undefined,
      qrPayload:
        input.paymentMethod === "UPI_QR"
          ? `upi://pay?pa=swiggy.campuspulse@axis&pn=SwiggyCampusPulse&am=${roundInr(input.amountInr).toFixed(2)}&tr=${paasId}&mode=02`
          : undefined,
      createdAt,
    };
  }

  foodCheckPaymentStatus(paasId: string): PaymentStatusResult {
    const orderId = this.paasToOrder.get(paasId);
    const rec = orderId ? this.foodOrders.get(orderId) : undefined;
    if (!rec) {
      throw new OrchError(404, "PAAS_TXN_NOT_FOUND", `Payment transaction '${paasId}' not found.`);
    }

    rec.pollCount += 1;
    const checkedAt = new Date().toISOString();

    if (rec.confirmed) {
      return {
        paasId,
        orderId: rec.orderId,
        status: "SUCCESS",
        npciRef: rec.npciRef,
        checkedAt,
      };
    }

    if (rec.forcePending || rec.pollCount < rec.confirmAfterPolls) {
      return {
        paasId,
        orderId: rec.orderId,
        status: "PENDING_PAYMENT",
        checkedAt,
      };
    }

    if (!rec.npciRef) {
      rec.npciRef = `NPCI${Date.now().toString().slice(-8)}${rec.orderId.slice(-4)}`;
    }
    return {
      paasId,
      orderId: rec.orderId,
      status: "SUCCESS",
      npciRef: rec.npciRef,
      checkedAt,
    };
  }

  /** Helper used only in mock simulation to release a held PENDING_PAYMENT txn after polling. */
  mockSettlePendingPayment(paasId: string): void {
    const orderId = this.paasToOrder.get(paasId);
    const rec = orderId ? this.foodOrders.get(orderId) : undefined;
    if (rec) {
      rec.forcePending = false;
      rec.confirmAfterPolls = 0;
    }
  }

  /** Strictly idempotent confirm_order matching Swiggy MCP contract. */
  foodConfirmOrder(input: {
    orderId: string;
    addressId: string;
    lat: number;
    lng: number;
  }): ConfirmOrderResult {
    this.counters.confirmOrderCalls += 1;
    const rec = this.foodOrders.get(input.orderId);
    if (!rec) {
      throw new OrchError(404, "ORDER_NOT_FOUND", `Order '${input.orderId}' not found.`);
    }
    if (rec.confirmed) {
      return {
        ...rec.confirmed,
        idempotentReplay: true,
      };
    }

    this.counters.confirmOrderUpstreamExecutions += 1;
    const confirmed: ConfirmOrderResult = {
      orderId: rec.orderId,
      status: "PLACED",
      addressId: input.addressId,
      lat: input.lat,
      lng: input.lng,
      confirmedAt: new Date().toISOString(),
      idempotentReplay: false,
      trackingEtaMinutes: 22,
    };
    rec.status = "PLACED";
    rec.confirmed = confirmed;
    return { ...confirmed };
  }

  foodTrackOrder(orderId: string): TrackFoodOrderResult {
    const rec = this.foodOrders.get(orderId);
    if (!rec) {
      throw new OrchError(404, "ORDER_NOT_FOUND", `Order '${orderId}' not found.`);
    }
    return {
      orderId,
      status: rec.status === "PLACED" ? "PREPARING" : "PLACED",
      etaMinutes: 20,
      updatedAt: new Date().toISOString(),
    };
  }

  // =========================================================================
  // Instamart Server (4 orchestrated tools)
  // =========================================================================

  imYourGoToItems(): InstamartProduct[] {
    return MOCK_INSTAMART_PRODUCTS.filter((p) => p.isGoTo && p.serviceable).map(
      ({ keywords: _kw, ...prod }) => ({ ...prod })
    );
  }

  imSearchProducts(query: string): InstamartProduct[] {
    const q = query.trim().toLowerCase();
    return MOCK_INSTAMART_PRODUCTS.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.keywords.some((kw) => q.includes(kw) || kw.includes(q))
    ).map(({ keywords: _kw, ...prod }) => ({ ...prod }));
  }

  imUpdateCart(cartId: string, addressId: string, items: InstamartCartItemInput[]): InstamartCart {
    const prev = this.imCarts.get(cartId);
    this.imCarts.set(cartId, {
      addressId,
      lines: items.map((i) => ({ ...i })),
      version: (prev?.version ?? 0) + 1,
    });
    return this.imGetCart(cartId);
  }

  imGetCart(cartId: string): InstamartCart {
    const state = this.imCarts.get(cartId) ?? {
      addressId: this.addresses[0]?.addressId ?? "ADDR-RACK-B-01",
      lines: [],
      version: 0,
    };

    const items: InstamartCartLine[] = [];
    const unserviceableItems: InstamartUnserviceableItem[] = [];
    let subtotalPaise = 0;

    for (const line of state.lines) {
      const prod = MOCK_INSTAMART_PRODUCTS.find(
        (p) => p.spinId === line.spinId && p.skuId === line.skuId
      );
      if (!prod) {
        unserviceableItems.push({
          spinId: line.spinId,
          skuId: line.skuId,
          name: line.skuId,
          reason: "SKU_NOT_FOUND_AT_POD",
        });
        continue;
      }
      if (!prod.serviceable || !prod.inStock) {
        unserviceableItems.push({
          spinId: prod.spinId,
          skuId: prod.skuId,
          name: prod.name,
          reason: !prod.serviceable ? "UNSERVICEABLE_AT_CAMPUS_POD" : "OUT_OF_STOCK",
        });
        continue;
      }
      const linePaise = toPaise(prod.priceInr) * line.quantity;
      subtotalPaise += linePaise;
      items.push({
        spinId: prod.spinId,
        skuId: prod.skuId,
        name: prod.name,
        packSize: prod.packSize,
        quantity: line.quantity,
        unitPriceInr: prod.priceInr,
        lineTotalInr: fromPaise(linePaise),
        serviceable: true,
      });
    }

    const subtotalInr = fromPaise(subtotalPaise);
    const minCartThresholdInr = PRICING_RULES.instamartMinCartInr;
    const minCartSatisfied = subtotalInr >= minCartThresholdInr;
    const shortfallInr =
      subtotalInr < minCartThresholdInr
        ? roundInr(minCartThresholdInr - subtotalInr)
        : 0;

    return {
      cartId,
      addressId: state.addressId,
      items,
      subtotalInr,
      minCartThresholdInr,
      minCartSatisfied,
      shortfallInr,
      unserviceableItems,
      version: state.version,
    };
  }

  // =========================================================================
  // Dineout Server (5 orchestrated tools)
  // =========================================================================

  dineoutSearchRestaurants(query?: string): DineoutRestaurant[] {
    const q = (query ?? "").trim().toLowerCase();
    return MOCK_DINEOUT_RESTAURANTS.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.area.toLowerCase().includes(q) ||
        r.cuisines.some((c) => c.toLowerCase().includes(q)) ||
        q.includes("dinner") ||
        q.includes("saturday")
    ).map(({ slots: _slots, ...rest }) => ({ ...rest }));
  }

  dineoutGetRestaurantDetails(restaurantId: string): DineoutRestaurantDetails {
    const found = MOCK_DINEOUT_RESTAURANTS.find((r) => r.restaurantId === restaurantId);
    if (!found) {
      throw new OrchError(404, "DINEOUT_NOT_FOUND", `Dineout restaurant '${restaurantId}' not found.`);
    }
    return {
      ...found,
      cuisines: [...found.cuisines],
      slots: found.slots.map((s) => ({ ...s })),
    };
  }

  dineoutGetAvailableSlots(restaurantId: string, day?: string): DineoutSlot[] {
    const found = MOCK_DINEOUT_RESTAURANTS.find((r) => r.restaurantId === restaurantId);
    if (!found) {
      throw new OrchError(404, "DINEOUT_NOT_FOUND", `Dineout restaurant '${restaurantId}' not found.`);
    }
    const dayUpper = day?.toUpperCase();
    return found.slots
      .filter((s) => (!dayUpper || s.day === dayUpper) && s.seatsLeft > 0)
      .map((s) => ({ ...s }));
  }

  dineoutBookTable(input: BookTableInput): BookingStatusResult {
    this.counters.bookTableCalls += 1;
    const found = MOCK_DINEOUT_RESTAURANTS.find((r) => r.restaurantId === input.restaurantId);
    if (!found) {
      throw new OrchError(404, "DINEOUT_NOT_FOUND", `Dineout restaurant '${input.restaurantId}' not found.`);
    }
    const slot = found.slots.find((s) => s.slotId === input.slotId);
    if (!slot) {
      throw new OrchError(404, "DINEOUT_SLOT_NOT_FOUND", `Slot '${input.slotId}' not found.`);
    }
    if (slot.seatsLeft < input.guestCount) {
      throw new OrchError(
        409,
        "DINEOUT_SEATS_UNAVAILABLE",
        `Slot '${slot.slotId}' has only ${slot.seatsLeft} seat(s) left; requested ${input.guestCount}.`
      );
    }
    slot.seatsLeft -= input.guestCount;
    const orderId = `DO-BKG-${randomUUID().slice(0, 8).toUpperCase()}`;
    const booking: BookingStatusResult = {
      orderId,
      restaurantId: found.restaurantId,
      restaurantName: found.name,
      slotId: slot.slotId,
      reservationTime: input.reservationTime,
      guestCount: input.guestCount,
      status: "CONFIRMED",
      dealItemId: input.itemId ?? slot.dealItemId,
      bookedAt: new Date().toISOString(),
    };
    this.dineoutBookings.set(orderId, booking);
    return { ...booking };
  }

  dineoutGetBookingStatus(orderId: string): BookingStatusResult {
    const booking = this.dineoutBookings.get(orderId);
    if (!booking) {
      throw new OrchError(404, "DINEOUT_BOOKING_NOT_FOUND", `Booking '${orderId}' not found.`);
    }
    return { ...booking };
  }

  // =========================================================================
  // Scenes Server (5 orchestrated tools)
  // =========================================================================

  scenesGetSavedLocations(): SceneLocation[] {
    return MOCK_SCENE_LOCATIONS.map((l) => ({ ...l }));
  }

  scenesDiscoverEvents(query?: string, day?: string): SceneEventSummary[] {
    const q = (query ?? "").trim().toLowerCase();
    const dayUpper = day?.toUpperCase();
    return MOCK_SCENE_EVENTS.filter((e) => {
      if (dayUpper && e.day !== dayUpper) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q)
      );
    }).map((e) => ({
      eventId: e.eventId,
      title: e.title,
      category: e.category,
      day: e.day,
      venueId: e.venueId,
      venueName: e.venueName,
      area: e.area,
      startingPriceInr: e.startingPriceInr,
    }));
  }

  scenesGetEventDetails(eventId: string): SceneEventDetails {
    const found = MOCK_SCENE_EVENTS.find((e) => e.eventId === eventId);
    if (!found) {
      throw new OrchError(404, "SCENE_EVENT_NOT_FOUND", `Event '${eventId}' not found.`);
    }
    return {
      eventId: found.eventId,
      title: found.title,
      category: found.category,
      description: found.description,
      day: found.day,
      venueId: found.venueId,
      venueName: found.venueName,
      area: found.area,
      latitude: found.latitude,
      longitude: found.longitude,
      durationMinutes: found.durationMinutes,
      startingPriceInr: found.startingPriceInr,
    };
  }

  scenesListEventShows(eventId: string, day?: string): SceneShow[] {
    const found = MOCK_SCENE_EVENTS.find((e) => e.eventId === eventId);
    if (!found) {
      throw new OrchError(404, "SCENE_EVENT_NOT_FOUND", `Event '${eventId}' not found.`);
    }
    const dayUpper = day?.toUpperCase();
    return found.shows
      .filter((s) => !dayUpper || s.day === dayUpper)
      .map((s) => ({ ...s }));
  }

  /**
   * Enforces verbatim `show_time_unix` integer match from `list_event_shows`.
   * Rejects any converted/rounded/drifted timestamp.
   */
  scenesCreateEventCart(input: CreateEventCartInput): EventCartResult {
    this.counters.createEventCartCalls += 1;
    if (!Number.isInteger(input.showTime)) {
      throw new OrchError(
        400,
        "SHOW_TIME_UNIX_NOT_VERBATIM",
        "showTime must be the verbatim integer show_time_unix returned by list_event_shows."
      );
    }

    let matchedShow: SceneShow | undefined;
    for (const evt of MOCK_SCENE_EVENTS) {
      const candidate = evt.shows.find(
        (s) => s.venueId === input.venueId && s.showId === input.showId && s.ticketId === input.ticketId
      );
      if (candidate) {
        matchedShow = candidate;
        break;
      }
    }

    if (!matchedShow) {
      throw new OrchError(404, "SCENE_SHOW_NOT_FOUND", `Show '${input.showId}' / ticket '${input.ticketId}' not found.`);
    }
    if (matchedShow.show_time_unix !== input.showTime) {
      throw new OrchError(
        400,
        "SHOW_TIME_UNIX_MISMATCH",
        `Expected verbatim show_time_unix ${matchedShow.show_time_unix}, received ${input.showTime}.`
      );
    }

    if (matchedShow.availableTickets < input.guestCount) {
      throw new OrchError(
        409,
        "SCENE_TICKETS_UNAVAILABLE",
        `Only ${matchedShow.availableTickets} ticket(s) remaining for show '${matchedShow.showId}'; requested ${input.guestCount}.`
      );
    }
    matchedShow.availableTickets -= input.guestCount;

    const totalPaise = toPaise(matchedShow.pricePerTicketInr) * input.guestCount;
    const cartKey = `SCENES-CART-${randomUUID().slice(0, 8).toUpperCase()}`;
    const result: EventCartResult = {
      cartKey,
      venueId: matchedShow.venueId,
      showId: matchedShow.showId,
      ticketId: matchedShow.ticketId,
      showTime: matchedShow.show_time_unix,
      guestCount: input.guestCount,
      unitPriceInr: matchedShow.pricePerTicketInr,
      totalAmountInr: fromPaise(totalPaise),
      checkoutMode: matchedShow.checkoutMode,
      showTimeUnixVerbatim: true,
    };
    this.sceneCarts.set(cartKey, result);
    return { ...result };
  }
}
