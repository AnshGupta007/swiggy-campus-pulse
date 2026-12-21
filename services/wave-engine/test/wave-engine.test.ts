import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MESS_SKIP_RULES,
  MessSkipCreditSchema,
  WAVE_RULES,
  WaveOrderSchema,
} from "@campus-pulse/contracts";
import { SwiggyMcpBridge } from "../src/services/mcp-adapter.js";
import { MessSkipService } from "../src/services/mess-skip-service.js";
import { RackService } from "../src/services/rack-service.js";
import { WaveService } from "../src/services/wave-service.js";
import { InMemoryWaveEngineStore } from "../src/store/memory-store.js";

function createTestServices() {
  const repo = new InMemoryWaveEngineStore();
  const mcp = new SwiggyMcpBridge("mock", "http://localhost:4002");
  const racks = new RackService(repo, "test-seal-secret-key", mcp);
  const waves = new WaveService(repo, racks, mcp);
  const mess = new MessSkipService(repo);
  return { repo, mcp, racks, waves, mess };
}

describe("Wave Engine, Thermal Rack Allocator & Mess-Skip Ledger", () => {
  it("(a) emits NUDGE_FLOORMATES at T-5 and triggers FALLBACK_ECO at T-0 when ordersCount < 3", async () => {
    const { repo, mcp, waves, racks } = createTestServices();

    const j1 = await waves.joinWave({
      siteId: "SITE-HOSTEL-B",
      windowTime: "20:30",
      windowDate: "2026-12-20",
      studentId: "STU-101",
      restaurantId: "REST-EATRIGHT-01",
      items: [{ itemId: "ITEM-ER-01", name: "Paneer Tikka Millet Bowl", quantity: 1, unitPriceInr: 149 }],
      instamartItems: [],
      applyMessCreditInr: 0,
      joinedAt: "2026-12-20T20:16:00.000+05:30",
    });

    const j2 = await waves.joinWave({
      siteId: "SITE-HOSTEL-B",
      windowTime: "20:30",
      windowDate: "2026-12-20",
      studentId: "STU-102",
      restaurantId: "REST-99STORE-01",
      items: [{ itemId: "ITEM-99-01", name: "Dal Tadka + 3 Phulka Combo", quantity: 1, unitPriceInr: 99 }],
      instamartItems: [],
      applyMessCreditInr: 0,
      joinedAt: "2026-12-20T20:20:00.000+05:30",
    });

    assert.equal(j1.wave.waveId, j2.wave.waveId);
    assert.equal(j2.wave.ordersCount, 2);

    // T-5 nudge check
    const nudgeEval = await waves.evaluateWave(j1.wave.waveId, {
      minutesRemaining: 5,
      autoAssignCubbies: true,
    });
    assert.equal(nudgeEval.action, "NUDGE_FLOORMATES");
    assert.equal(nudgeEval.wave.status, "OPEN");
    assert.ok(mcp.emittedLog.some((e) => e.type === "NUDGE_FLOORMATES"));

    // T-0 Hard 3.0x Minimum Wave-Unlock Gate -> FALLBACK_ECO
    const cutoffEval = await waves.evaluateWave(j1.wave.waveId, {
      minutesRemaining: 0,
      autoAssignCubbies: true,
    });
    assert.equal(cutoffEval.action, "FALLBACK_ECO");
    assert.equal(cutoffEval.transitioned, true);
    assert.equal(cutoffEval.wave.status, "FALLBACK_ECO");
    assert.equal(cutoffEval.fallbackReason, "SUB_SCALE_BATCH");
    assert.equal(Object.keys(cutoffEval.wave.cubbyAssignments).length, 0);
    WaveOrderSchema.parse(cutoffEval.wave);

    const storedOrders = repo.listOrdersByWave(j1.wave.waveId);
    assert.equal(storedOrders.length, 2);
    for (const order of storedOrders) {
      assert.equal(order.routing, "FALLBACK_ECO");
      assert.equal(order.pricing.mode, "FALLBACK_ECO");
      assert.equal(order.pricing.deliveryFeeInr, 29);
    }

    // Cannot join or assign rack cubbies for a FALLBACK_ECO wave
    await assert.rejects(
      () =>
        waves.joinWave({
          siteId: "SITE-HOSTEL-B",
          windowTime: "20:30",
          windowDate: "2026-12-20",
          studentId: "STU-103",
          restaurantId: "REST-EATRIGHT-01",
          items: [{ itemId: "ITEM-ER-01", name: "Paneer Tikka Millet Bowl", quantity: 1, unitPriceInr: 149 }],
          instamartItems: [],
          applyMessCreditInr: 0,
          joinedAt: "2026-12-20T20:31:00.000+05:30",
        }),
      (err: unknown) => err instanceof Error && "code" in err && err.code === "WAVE_NOT_OPEN"
    );

    await assert.rejects(
      () =>
        racks.assignRackCubbies("RACK-B-01", {
          waveId: j1.wave.waveId,
          tamperSealVerified: true,
        }),
      (err: unknown) =>
        err instanceof Error && "code" in err && err.code === "WAVE_NOT_LOCKED_FOR_RACK"
    );
  });

  it("(b) locks wave at >=3 orders, groups <=2 kitchens within 2 km, assigns unique QR cubbies, and validates seal/OTP/expiry", async () => {
    const { repo, waves, racks } = createTestServices();

    const baseJoin = {
      siteId: "SITE-HOSTEL-B",
      windowTime: "22:30",
      windowDate: "2026-12-20",
      instamartItems: [],
      applyMessCreditInr: 0,
    };

    const o1 = await waves.joinWave({
      ...baseJoin,
      studentId: "STU-101",
      restaurantId: "REST-EATRIGHT-01",
      items: [{ itemId: "ITEM-ER-01", name: "Paneer Tikka Millet Bowl", quantity: 1, unitPriceInr: 149 }],
      joinedAt: "2026-12-20T22:16:00.000+05:30",
    });
    const o2 = await waves.joinWave({
      ...baseJoin,
      studentId: "STU-102",
      restaurantId: "REST-99STORE-01",
      items: [{ itemId: "ITEM-99-01", name: "Dal Tadka Combo", quantity: 1, unitPriceInr: 99 }],
      joinedAt: "2026-12-20T22:18:00.000+05:30",
    });
    const o3 = await waves.joinWave({
      ...baseJoin,
      studentId: "STU-103",
      restaurantId: "REST-EATRIGHT-01",
      items: [{ itemId: "ITEM-ER-02", name: "Grilled Chicken Quinoa Bowl", quantity: 1, unitPriceInr: 169 }],
      joinedAt: "2026-12-20T22:20:00.000+05:30",
    });
    // Outlier kitchen > 2.5 km away (must be excluded from LOCKED cluster and routed to FALLBACK_ECO)
    const oFar = await waves.joinWave({
      ...baseJoin,
      studentId: "STU-104",
      restaurantId: "REST-MIDNIGHT-01",
      items: [{ itemId: "ITEM-MN-01", name: "Kathi Roll", quantity: 1, unitPriceInr: 139 }],
      joinedAt: "2026-12-20T22:21:00.000+05:30",
    });

    const waveId = o1.wave.waveId;

    // T-5 check passes threshold
    const t5 = await waves.evaluateWave(waveId, { minutesRemaining: 5, autoAssignCubbies: true });
    assert.equal(t5.action, "READY_TO_LOCK");

    // T-0 locks the 3 adjacent orders across 2 kitchens within 2 km and assigns unique QR cubbies
    const locked = await waves.evaluateWave(waveId, {
      minutesRemaining: 0,
      evaluatedAt: "2026-12-20T22:30:00.000+05:30",
      autoAssignCubbies: true,
    });
    assert.equal(locked.action, "WAVE_LOCKED");
    assert.equal(locked.wave.status, "LOCKED");
    assert.equal(locked.wave.ordersCount, 3);
    assert.ok(locked.wave.restaurantIds.length <= WAVE_RULES.maxKitchensPerWave);
    assert.ok(locked.clusterAnalysis?.winningCluster);
    assert.ok(locked.clusterAnalysis.winningCluster.pairwiseDistanceKm <= WAVE_RULES.maxKitchenDistanceKm);
    assert.deepEqual(locked.excludedFallbackOrderIds, [oFar.order.orderId]);
    assert.equal(repo.getOrderById(oFar.order.orderId)?.routing, "FALLBACK_ECO");

    const cubbyIds = Object.values(locked.wave.cubbyAssignments);
    assert.equal(cubbyIds.length, 3);
    assert.equal(new Set(cubbyIds).size, 3, "Every locked order must receive a unique cubby ID");
    WaveOrderSchema.parse(locked.wave);

    // Dispatch wave
    const dispatched = await waves.dispatchWave(waveId, {
      riderId: "RIDER-42",
      dispatchedAt: "2026-12-20T22:33:00.000+05:30",
    });
    assert.equal(dispatched.wave.status, "DISPATCHED");

    // Rider confirms rack drop with photo URL (uses server time so pickup window is live)
    const rackDrop = await racks.assignRackCubbies("RACK-B-01", {
      waveId,
      riderId: "RIDER-42",
      dropPhotoUrl: "https://cdn.campus-pulse.local/drops/wave-b-2230.jpg",
      tamperSealVerified: true,
    });
    assert.equal(rackDrop.waveStatus, "RACK_DROPPED");
    assert.deepEqual(rackDrop.cubbyAssignments, locked.wave.cubbyAssignments);

    const firstCubby = rackDrop.assigned[0]!;
    assert.ok(firstCubby.qrSealToken?.startsWith("CPSEAL."));
    assert.match(firstCubby.otp ?? "", /^\d{6}$/);
    assert.equal(firstCubby.dropPhotoUrl, "https://cdn.campus-pulse.local/drops/wave-b-2230.jpg");

    // Reject tampered QR seal token
    await assert.rejects(
      () =>
        racks.unlockCubby("RACK-B-01", {
          cubbyId: firstCubby.cubbyId,
          studentId: o1.order.studentId,
          qrSealToken: `${firstCubby.qrSealToken}TAMPERED`,
          unlockedAt: "2026-12-20T22:49:00.000+05:30",
        }),
      (err: unknown) => err instanceof Error && "code" in err && err.code === "TAMPERED_SEAL_TOKEN"
    );

    // Reject invalid OTP
    await assert.rejects(
      () =>
        racks.unlockCubby("RACK-B-01", {
          cubbyId: firstCubby.cubbyId,
          studentId: o1.order.studentId,
          otp: firstCubby.otp === "000000" ? "111111" : "000000",
          unlockedAt: "2026-12-20T22:49:00.000+05:30",
        }),
      (err: unknown) => err instanceof Error && "code" in err && err.code === "INVALID_OTP"
    );

    // Valid unlock via QR seal token within 15 min
    const unlocked1 = await racks.unlockCubby("RACK-B-01", {
      cubbyId: firstCubby.cubbyId,
      orderId: o1.order.orderId,
      studentId: o1.order.studentId,
      qrSealToken: firstCubby.qrSealToken!,
      unlockedAt: "2026-12-20T22:49:00.000+05:30",
    });
    assert.equal(unlocked1.status, "UNLOCKED");
    assert.equal(unlocked1.tamperVerified, true);
    assert.ok(typeof unlocked1.pickupLatencySeconds === "number" && unlocked1.pickupLatencySeconds >= 0);

    // Reject duplicate unlock
    await assert.rejects(
      () =>
        racks.unlockCubby("RACK-B-01", {
          cubbyId: firstCubby.cubbyId,
          otp: firstCubby.otp!,
          unlockedAt: "2026-12-20T22:50:00.000+05:30",
        }),
      (err: unknown) => err instanceof Error && "code" in err && err.code === "ALREADY_UNLOCKED"
    );

    // Valid unlock via OTP for second cubby
    const secondCubby = rackDrop.assigned[1]!;
    const unlocked2 = await racks.unlockCubby("RACK-B-01", {
      cubbyId: secondCubby.cubbyId,
      studentId: secondCubby.studentId ?? undefined,
      otp: secondCubby.otp!,
    });
    assert.equal(unlocked2.status, "UNLOCKED");
    assert.equal(unlocked2.verificationMethod, "OTP");

    // Reject third cubby when pickup window has expired relative to server time
    const thirdCubby = rackDrop.assigned[2]!;
    repo.saveCubby({
      ...thirdCubby,
      pickupDeadlineAt: "2020-01-01T00:00:00.000+05:30",
    });
    await assert.rejects(
      () =>
        racks.unlockCubby("RACK-B-01", {
          cubbyId: thirdCubby.cubbyId,
          studentId: thirdCubby.studentId ?? undefined,
          otp: thirdCubby.otp!,
        }),
      (err: unknown) => err instanceof Error && "code" in err && err.code === "PICKUP_WINDOW_EXPIRED"
    );
    assert.ok(o2.order.orderId && o3.order.orderId);
  });

  it("(c) Mess-Skip rejects skips <2h before mealtime, enforces 15/month cap, and credits exactly Rs 45", () => {
    const { mess } = createTestServices();

    // 1h 59m before dinner (20:00 IST) -> MUST reject
    assert.throws(
      () =>
        mess.skipMeal({
          studentId: "STU-201",
          hostelId: "SITE-HOSTEL-B",
          mealSlot: "DINNER",
          mealDate: "2026-12-21",
          mealStartsAt: "2026-12-21T20:00:00.000+05:30",
          skippedAt: "2026-12-21T18:01:00.000+05:30",
        }),
      (err: unknown) => err instanceof Error && "code" in err && err.code === "MESS_SKIP_CUTOFF_PASSED"
    );

    // PG hub is ineligible for hostel mess-skip
    assert.throws(
      () =>
        mess.skipMeal({
          studentId: "STU-201",
          hostelId: "SITE-PG-NORTH",
          mealSlot: "DINNER",
          mealDate: "2026-12-21",
          skippedAt: "2026-12-21T15:00:00.000+05:30",
        }),
      (err: unknown) => err instanceof Error && "code" in err && err.code === "MESS_SKIP_HOSTELS_ONLY"
    );

    // Exact 2h boundary (18:00 for 20:00 dinner) -> MUST succeed with Rs 45
    const skipped = mess.skipMeal({
      studentId: "STU-201",
      hostelId: "SITE-HOSTEL-B",
      mealSlot: "DINNER",
      mealDate: "2026-12-21",
      mealStartsAt: "2026-12-21T20:00:00.000+05:30",
      skippedAt: "2026-12-21T18:00:00.000+05:30",
    });
    MessSkipCreditSchema.parse(skipped.credit);
    assert.equal(skipped.credit.messSavedInr, 65);
    assert.equal(skipped.credit.contractorGainInr, 35);
    assert.equal(skipped.credit.messFundContributionInr, 30);
    assert.equal(skipped.credit.brandCoFundInr, 15);
    assert.equal(skipped.credit.studentCreditInr, 45);
    assert.equal(skipped.credit.status, "CREDITED");
    assert.equal(skipped.wallet.availableBalanceInr, 45);

    // Verify 14-day expiry timestamp
    const expiryDeltaDays =
      (Date.parse(skipped.credit.expiresAt) - Date.parse(skipped.credit.skippedAt)) /
      (24 * 60 * 60 * 1000);
    assert.equal(expiryDeltaDays, MESS_SKIP_RULES.creditExpiryDays);

    // Duplicate skip on same slot & date -> 409
    assert.throws(
      () =>
        mess.skipMeal({
          studentId: "STU-201",
          hostelId: "SITE-HOSTEL-B",
          mealSlot: "DINNER",
          mealDate: "2026-12-21",
          mealStartsAt: "2026-12-21T20:00:00.000+05:30",
          skippedAt: "2026-12-21T16:00:00.000+05:30",
        }),
      (err: unknown) => err instanceof Error && "code" in err && err.code === "MEAL_ALREADY_SKIPPED"
    );

    // Fill remaining 14 skips in December 2026 -> total 15 allowed
    for (let day = 1; day <= 14; day += 1) {
      const dd = String(day).padStart(2, "0");
      mess.skipMeal({
        studentId: "STU-201",
        hostelId: "SITE-HOSTEL-B",
        mealSlot: "LUNCH",
        mealDate: `2026-12-${dd}`,
        skippedAt: `2026-12-${dd}T09:00:00.000+05:30`,
      });
    }

    const fullWallet = mess.getStudentCredits("STU-201", {
      monthKey: "2026-12",
      nowIso: "2026-12-21T18:30:00.000+05:30",
    });
    assert.equal(fullWallet.skipsUsedThisMonth, 15);
    assert.equal(fullWallet.skipsRemainingThisMonth, 0);

    // 16th skip in the same month -> rejected
    assert.throws(
      () =>
        mess.skipMeal({
          studentId: "STU-201",
          hostelId: "SITE-HOSTEL-B",
          mealSlot: "LUNCH",
          mealDate: "2026-12-22",
          skippedAt: "2026-12-22T09:00:00.000+05:30",
        }),
      (err: unknown) => err instanceof Error && "code" in err && err.code === "MONTHLY_SKIP_CAP_REACHED"
    );

    // Check 14-day expiry marks older Dec 1-7 (09:00) credits as EXPIRED when inspected on Dec 21 18:30
    assert.equal(fullWallet.expiredBalanceInr, 7 * 45);
    assert.equal(fullWallet.availableBalanceInr, 8 * 45);

    // Redeem the active Dec 21 credit
    const redeemed = mess.redeemCredit(skipped.credit.creditId, {
      redeemedAt: "2026-12-22T20:10:00.000+05:30",
    });
    assert.equal(redeemed.credit.status, "REDEEMED");
  });
});
