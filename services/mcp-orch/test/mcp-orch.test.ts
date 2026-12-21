import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import { SquadSplitSessionSchema } from "@campus-pulse/contracts";
import { createMcpOrchApp, type McpOrchApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { deriveCodeChallengeS256 } from "../src/mcp/oauth-pkce.js";
import { parseStreamableHttpPayload } from "../src/mcp/streamable-http.js";
import { toPaise } from "../src/money.js";

const EXAM_NIGHT_PROMPT =
  "11:30 PM Wave for Block B Gate - Rs 200/head, 2 EatRight paneer rolls, 2 biryanis, plus 4 cold coffees";

const WEEKEND_PROMPT =
  "Redeem DineCash for Saturday comedy + dinner under Rs 500/head";

async function startTestServer(mode: "mock" | "live" = "mock"): Promise<{
  app: McpOrchApp;
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const config = loadConfig({
    SWIGGY_MCP_MODE: mode,
    PORT: "0",
    // Point at a closed local port so Wave Engine automatically exercises mock fallback.
    WAVE_ENGINE_URL: "http://127.0.0.1:49999",
    WAVE_ENGINE_TIMEOUT_MS: "200",
  });
  const app = createMcpOrchApp(config);
  await new Promise<void>((resolve) => app.server.listen(0, "127.0.0.1", () => resolve()));
  const address = app.server.address() as AddressInfo;
  return {
    app,
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        app.server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

async function postJson<T>(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

describe("@campus-pulse/mcp-orch (SWIGGY_MCP_MODE=mock)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  it("(a) routes exam-night Food + Instamart prompt in parallel to Rs 200.15/student checkout", async () => {
    const ctx = await startTestServer("mock");
    cleanups.push(ctx.close);

    const { status, data } = await postJson<any>(`${ctx.baseUrl}/copilot/prompt`, {
      prompt: EXAM_NIGHT_PROMPT,
    });

    assert.equal(status, 200);
    assert.equal(data.intent, "CAMPUS_WAVE_COMBO");
    assert.equal(data.mode, "mock");
    assert.equal(data.waveSource, "mock-fallback");
    assert.equal(data.site.siteId, "SITE-HOSTEL-B");
    assert.equal(data.wave.windowTime, "23:30");

    assert.deepEqual(data.parallelExecution.executedServers, ["food", "im"]);
    assert.equal(data.parallelExecution.completedInParallel, true);

    // Food cart checks
    assert.equal(data.foodCart.subtotalInr, 700);
    assert.equal(data.foodCart.appliedCoupon, "CAMPUS20");
    assert.equal(data.foodCart.couponDiscountInr, 140);
    assert.equal(data.foodCart.discountedSubtotalInr, 560);
    assert.equal(data.foodCart.foodGstInr, 28);

    // Instamart cart checks (>= Rs 99, no unserviceable items)
    assert.equal(data.instamartCart.subtotalInr, 236);
    assert.equal(data.instamartCart.minCartSatisfied, true);
    assert.equal(data.instamartCart.unserviceableItems.length, 0);
    assert.equal(data.instamartCart.items[0].spinId, "SPIN_IM_COLDCOFFEE_250");
    assert.equal(data.instamartCart.items[0].skuId, "IM-COLDCOFFEE-250");

    // Frozen pricing breakdown checks -> EXACT Rs 800.60 total / Rs 200.15 per student
    const cb = data.checkoutBreakdown;
    assert.equal(cb.waveDeliveryFeeInr, 0);
    assert.equal(cb.wavePackagingFeeInr, 0);
    assert.equal(cb.flatCampusFeePerOrderInr, 5);
    assert.equal(cb.flatCampusFeeTotalInr, 20);
    assert.equal(cb.deliveryGstInr, 1);
    assert.equal(cb.gigWelfareCessInr, 0.6);
    assert.equal(cb.messSkipCreditAppliedInr, 45);
    assert.equal(cb.grossTotalInr, 845.6);
    assert.equal(cb.totalPayableInr, 800.6);
    assert.equal(cb.perStudentInr, 200.15);
    assert.equal(cb.dineCashEarnedInr, 40);

    // Frozen SquadSplitSession schema conformance & exact paise sums
    const candidateSession = {
      splitId: "SPLIT-CHECK",
      waveId: data.suggestedSplit.waveId,
      totalAmountInr: data.suggestedSplit.totalAmountInr,
      members: data.suggestedSplit.members,
      dineCashEarned: data.suggestedSplit.dineCashEarned,
    };
    SquadSplitSessionSchema.parse(candidateSession);
    const equalSumPaise = data.suggestedSplit.members.reduce(
      (sum: number, m: { shareInr: number }) => sum + toPaise(m.shareInr),
      0
    );
    const itemWiseSumPaise = data.suggestedSplit.itemWiseMembers.reduce(
      (sum: number, m: { shareInr: number }) => sum + toPaise(m.shareInr),
      0
    );
    assert.equal(equalSumPaise, 80060);
    assert.equal(itemWiseSumPaise, 80060);

    // Cart lock is active immediately after MCP prompt creates IM cart
    assert.ok(data.cartLock.lockId);
    const lockRes = await fetch(`${ctx.baseUrl}/carts/im/${data.cartLock.cartId}/lock`);
    const lockBody = (await lockRes.json()) as any;
    assert.equal(lockBody.locked, true);
    assert.equal(lockBody.lock.lockId, data.cartLock.lockId);
  });

  it("(b) blocks place_food_order for unpaid squad member, enforces cart lock, PENDING_PAYMENT gate, raw VPA block, and idempotent confirm_order", async () => {
    const ctx = await startTestServer("mock");
    cleanups.push(ctx.close);

    // 1. Seed carts from exam-night prompt
    const promptRes = await postJson<any>(`${ctx.baseUrl}/copilot/prompt`, {
      prompt: EXAM_NIGHT_PROMPT,
    });
    assert.equal(promptRes.status, 200);
    const p = promptRes.data;

    // 2. Reject raw VPA on split creation
    const badCreate = await postJson<any>(`${ctx.baseUrl}/splits/create`, {
      waveId: p.wave.waveId,
      totalAmountInr: p.checkoutBreakdown.totalPayableInr,
      members: p.suggestedSplit.members,
      vpa: "student@okaxis",
    });
    assert.equal(badCreate.status, 400);
    assert.equal(badCreate.data.error.code, "RAW_VPA_NOT_ALLOWED");

    // 3. Create split session & transfer Instamart cart sync lock
    const createRes = await postJson<any>(`${ctx.baseUrl}/splits/create`, {
      waveId: p.wave.waveId,
      totalAmountInr: p.checkoutBreakdown.totalPayableInr,
      members: p.suggestedSplit.members.map((m: any) => ({
        userId: m.userId,
        name: m.name,
        items: m.items,
        shareInr: m.shareInr,
      })),
      dineCashEarned: p.checkoutBreakdown.dineCashEarnedInr,
      foodCartId: p.foodCart.cartId,
      imCartId: p.cartLock.cartId,
      existingLockId: p.cartLock.lockId,
      addressId: p.deliveryAddress.addressId,
      lat: p.deliveryAddress.lat,
      lng: p.deliveryAddress.lng,
      appliedMessSkipCreditIds: p.checkoutBreakdown.appliedMessSkipCreditIds,
    });
    assert.equal(createRes.status, 201);
    const splitId = createRes.data.split.splitId;

    // 4. Mobile app overwrite on locked Instamart cart must fail with HTTP 423
    const mobileOverwrite = await postJson<any>(
      `${ctx.baseUrl}/carts/im/${p.cartLock.cartId}/update`,
      {
        addressId: p.deliveryAddress.addressId,
        source: "MOBILE_APP",
        items: [{ spinId: "SPIN_IM_MAGGI_4PK", skuId: "IM-MAGGI-4PK", quantity: 2 }],
      }
    );
    assert.equal(mobileOverwrite.status, 423);
    assert.equal(mobileOverwrite.data.error.code, "CART_SYNC_LOCKED");

    // 5. Reject raw VPA / UPI_COLLECT on /splits/:id/pay
    const badPay = await postJson<any>(`${ctx.baseUrl}/splits/${splitId}/pay`, {
      userId: "STU-101",
      method: "UPI_COLLECT",
    });
    assert.equal(badPay.status, 400);
    assert.equal(badPay.data.error.code, "RAW_VPA_NOT_ALLOWED");

    // 6. Pay only 3 of 4 squad members (and verify duplicate payment is idempotent)
    for (const userId of ["STU-101", "STU-102", "STU-103"]) {
      const payRes = await postJson<any>(`${ctx.baseUrl}/splits/${splitId}/pay`, {
        userId,
        method: "UPI_INTENT",
        intentApp: "gpay",
      });
      assert.equal(payRes.status, 200);
      assert.equal(payRes.data.alreadyPaid, false);
    }
    const dupPay = await postJson<any>(`${ctx.baseUrl}/splits/${splitId}/pay`, {
      userId: "STU-101",
      method: "UPI_INTENT",
    });
    assert.equal(dupPay.status, 200);
    assert.equal(dupPay.data.alreadyPaid, true);

    // 7. Unpaid 4th member MUST block place_food_order completely!
    const blocked = await postJson<any>(`${ctx.baseUrl}/splits/${splitId}/finalize`, {
      paymentMethod: "UPI_INTENT",
    });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.data.error.code, "SQUAD_PAYMENT_INCOMPLETE");
    assert.equal(blocked.data.error.details.placeOrderBlocked, true);
    assert.equal(blocked.data.error.details.pendingMembers.length, 1);
    assert.equal(blocked.data.error.details.pendingMembers[0].userId, "STU-104");
    assert.equal(ctx.app.mcp.mock.counters.placeFoodOrderCalls, 0);

    // 8. Pay 4th member via Scan-QR
    const finalPay = await postJson<any>(`${ctx.baseUrl}/splits/${splitId}/pay`, {
      userId: "STU-104",
      method: "UPI_QR",
    });
    assert.equal(finalPay.status, 200);
    assert.equal(finalPay.data.summary.allPaid, true);

    // 9. Finalize while payment gateway holds PENDING_PAYMENT -> confirm_order MUST NOT run
    const pending = await postJson<any>(`${ctx.baseUrl}/splits/${splitId}/finalize`, {
      paymentMethod: "UPI_INTENT",
      simulatePendingPayment: true,
    });
    assert.equal(pending.status, 202);
    assert.equal(pending.data.paymentState, "PENDING_PAYMENT");
    assert.equal(pending.data.foodOrder.status, "PENDING_PAYMENT");
    assert.equal(ctx.app.mcp.mock.counters.placeFoodOrderCalls, 1);
    assert.equal(ctx.app.mcp.mock.counters.confirmOrderCalls, 0);

    // 10. Simulate terminal payment SUCCESS -> confirm_order runs exactly once
    ctx.app.mcp.mock.mockSettlePendingPayment(pending.data.foodOrder.paasId);
    const confirmed = await postJson<any>(`${ctx.baseUrl}/splits/${splitId}/finalize`, {
      paymentMethod: "UPI_INTENT",
    });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.data.paymentState, "CONFIRMED");
    assert.equal(confirmed.data.confirmedOrder.status, "PLACED");
    assert.equal(confirmed.data.confirmedOrder.idempotentReplay, false);
    assert.equal(ctx.app.mcp.mock.counters.confirmOrderUpstreamExecutions, 1);

    // Cart sync lock released after confirmation
    const lockAfter = await fetch(`${ctx.baseUrl}/carts/im/${p.cartLock.cartId}/lock`);
    const lockAfterBody = (await lockAfter.json()) as any;
    assert.equal(lockAfterBody.locked, false);

    // Applied Mess-Skip credit marked REDEEMED
    const ledgerRes = await fetch(`${ctx.baseUrl}/copilot/ledger`);
    const ledger = (await ledgerRes.json()) as any;
    const redeemed = ledger.messSkipCredits.find((c: any) => c.studentId === "STU-101");
    assert.equal(redeemed.status, "REDEEMED");

    // 11. Duplicate finalize retry MUST be strictly idempotent
    const replay = await postJson<any>(`${ctx.baseUrl}/splits/${splitId}/finalize`, {
      paymentMethod: "UPI_INTENT",
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.data.idempotentReplay, true);
    assert.equal(replay.data.confirmedOrder.idempotentReplay, true);
    assert.equal(replay.data.confirmedOrder.orderId, confirmed.data.confirmedOrder.orderId);
    assert.equal(ctx.app.mcp.mock.counters.placeFoodOrderCalls, 1);
    assert.equal(ctx.app.mcp.mock.counters.confirmOrderUpstreamExecutions, 1);
  });

  it("(c) orchestrates weekend Scenes + Dineout DineCash redemption under Rs 500/head with verbatim show_time_unix", async () => {
    const ctx = await startTestServer("mock");
    cleanups.push(ctx.close);

    const { status, data } = await postJson<any>(`${ctx.baseUrl}/copilot/prompt`, {
      prompt: WEEKEND_PROMPT,
    });

    assert.equal(status, 200);
    assert.equal(data.intent, "WEEKEND_OUTING");
    assert.deepEqual(data.parallelExecution.executedServers, ["scenes", "dineout"]);
    assert.equal(data.parallelExecution.completedInParallel, true);

    // Scenes verbatim show_time_unix check (Sat, 26 Dec 2026 18:30:00 IST)
    assert.equal(data.scenes.selectedShow.show_time_unix, 1798290000);
    assert.equal(data.scenes.eventCart.showTime, 1798290000);
    assert.equal(data.scenes.showTimeUnixVerbatim, true);
    assert.equal(data.scenes.eventCart.checkoutMode, "UPI");

    // DineCash actually brings gross Rs 528/head down to Rs 488/head (<= Rs 500/head)
    const bs = data.budgetSummary;
    assert.equal(bs.guestCount, 4);
    assert.equal(bs.scenesTotalInr, 1196);
    assert.equal(bs.dineoutTotalInr, 916);
    assert.equal(bs.grossTotalInr, 2112);
    assert.equal(bs.dineCashRedeemedInr, 160);
    assert.equal(bs.netTotalInr, 1952);
    assert.equal(bs.netPerHeadInr, 488);
    assert.equal(bs.withinBudget, true);

    // Confirm Dineout table booking and verify get_booking_status
    const booked = await postJson<any>(`${ctx.baseUrl}/weekend/confirm`, {
      restaurantId: data.dineout.restaurant.restaurantId,
      slotId: data.dineout.selectedSlot.slotId,
      itemId: data.dineout.selectedSlot.dealItemId,
      reservationTime: data.dineout.selectedSlot.reservationTime,
      guestCount: 4,
      latitude: data.dineout.restaurant.latitude,
      longitude: data.dineout.restaurant.longitude,
    });
    assert.equal(booked.status, 201);
    assert.equal(booked.data.booking.status, "CONFIRMED");
    assert.equal(ctx.app.mcp.mock.counters.bookTableCalls, 1);

    // Drifted non-verbatim show_time_unix MUST be rejected by Scenes adapter
    await assert.rejects(
      () =>
        ctx.app.mcp.scenes.create_event_cart({
          venueId: data.scenes.selectedShow.venueId,
          showId: data.scenes.selectedShow.showId,
          ticketId: data.scenes.selectedShow.ticketId,
          showTime: 1798290001,
          guestCount: 4,
          latitude: data.scenes.event.latitude,
          longitude: data.scenes.event.longitude,
        }),
      /verbatim show_time_unix/i
    );
  });

  it("enforces OPEN restaurant filtering, Instamart Rs 99 min cart, unserviceableItems, OAuth 2.1 PKCE, and SSE parsing", async () => {
    const ctx = await startTestServer("mock");
    cleanups.push(ctx.close);

    // 1. Food discovery strictly filters CLOSED restaurants
    const openRestaurants = await ctx.app.mcp.food.search_restaurants();
    assert.ok(openRestaurants.length >= 2);
    assert.ok(openRestaurants.every((r) => r.availabilityStatus === "OPEN"));
    assert.ok(!openRestaurants.some((r) => r.restaurantId === "REST-CLOSED-01"));

    // 2. Instamart min cart Rs 99 & unserviceableItems reporting
    const underMin = await ctx.app.mcp.im.update_cart({
      cartId: "IM-UNDER-MIN",
      addressId: "ADDR-RACK-B-01",
      items: [
        { spinId: "SPIN_IM_COLDCOFFEE_250", skuId: "IM-COLDCOFFEE-250", quantity: 1 },
        { spinId: "SPIN_IM_GELATO_UNSVC", skuId: "IM-GELATO-500", quantity: 1 },
      ],
    });
    assert.equal(underMin.subtotalInr, 59);
    assert.equal(underMin.minCartSatisfied, false);
    assert.equal(underMin.shortfallInr, 40);
    assert.equal(underMin.unserviceableItems.length, 1);
    assert.equal(underMin.unserviceableItems[0]?.skuId, "IM-GELATO-500");

    // 3. OAuth 2.1 PKCE S256 generation and safe metadata (never leaks verifier/token)
    const pkceRes = await fetch(`${ctx.baseUrl}/auth/pkce/start`);
    const pkce = (await pkceRes.json()) as any;
    assert.equal(pkce.codeChallengeMethod, "S256");
    assert.equal(pkce.codeVerifier, undefined);
    assert.ok(pkce.authorizationUrl.includes("code_challenge_method=S256"));
    const expectedChallenge = createHash("sha256").update("test-verifier", "ascii").digest("base64url");
    assert.equal(deriveCodeChallengeS256("test-verifier"), expectedChallenge);

    // 4. Health & tools catalog expose all 4 servers and upstream counts (20/16/11/15)
    const toolsRes = await fetch(`${ctx.baseUrl}/mcp/tools`);
    const toolsBody = (await toolsRes.json()) as any;
    const counts = Object.fromEntries(
      toolsBody.servers.map((s: any) => [s.server, s.upstreamToolCount])
    );
    assert.deepEqual(counts, { food: 20, im: 16, dineout: 11, scenes: 15 });

    // 5. Streamable HTTP parser handles both JSON and SSE responses
    const sse = parseStreamableHttpPayload(
      "text/event-stream",
      'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\n'
    );
    assert.deepEqual(sse.result, { ok: true });
    const json = parseStreamableHttpPayload(
      "application/json",
      '{"jsonrpc":"2.0","id":2,"result":{"count":4}}'
    );
    assert.deepEqual(json.result, { count: 4 });
  });
});
