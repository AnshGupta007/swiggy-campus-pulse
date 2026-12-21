import "./_setup";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  CAMPUS_SITES,
  CampusSiteSchema,
  MESS_SKIP_RULES,
  MessSkipCreditSchema,
  PRICING_RULES,
  WAVE_RULES,
  WaveOrderSchema,
  type RackCubbyRecord,
} from "@campus-pulse/contracts";
import {
  WAVE_PARTNER_RESTAURANTS,
  aggregateWavePrepItems,
} from "../src/lib/fixtures";
import {
  bootstrapOps,
  resetOpsStore,
  toggleOrderSeals,
  toggleSponsorSlot,
  transitionWave,
  verifyRiderQr,
} from "../src/lib/ops-store";

const savedEnv = {
  OPS_STANDALONE_ONLY: process.env.OPS_STANDALONE_ONLY,
  SWIGGY_MCP_MODE: process.env.SWIGGY_MCP_MODE,
  WAVE_ENGINE_URL: process.env.WAVE_ENGINE_URL,
};

beforeEach(() => {
  process.env.OPS_STANDALONE_ONLY = "true";
  process.env.SWIGGY_MCP_MODE = "mock";
  process.env.WAVE_ENGINE_URL = "http://127.0.0.1:49999";
  resetOpsStore();
});

afterEach(() => {
  if (savedEnv.OPS_STANDALONE_ONLY === undefined) {
    delete process.env.OPS_STANDALONE_ONLY;
  } else {
    process.env.OPS_STANDALONE_ONLY = savedEnv.OPS_STANDALONE_ONLY;
  }
  if (savedEnv.SWIGGY_MCP_MODE === undefined) {
    delete process.env.SWIGGY_MCP_MODE;
  } else {
    process.env.SWIGGY_MCP_MODE = savedEnv.SWIGGY_MCP_MODE;
  }
  if (savedEnv.WAVE_ENGINE_URL === undefined) {
    delete process.env.WAVE_ENGINE_URL;
  } else {
    process.env.WAVE_ENGINE_URL = savedEnv.WAVE_ENGINE_URL;
  }
  resetOpsStore();
});

describe("Contract alignment with @campus-pulse/contracts", () => {
  it("verifies frozen PRICING_RULES, WAVE_RULES, and MESS_SKIP_RULES", () => {
    assert.equal(PRICING_RULES.waveDeliveryFeeInr, 0);
    assert.equal(PRICING_RULES.wavePackagingFeeInr, 0);
    assert.equal(PRICING_RULES.flatCampusFeeInr, 5);
    assert.equal(PRICING_RULES.dineCashEarnedPerOrderInr, 10);
    assert.equal(PRICING_RULES.instamartMinCartInr, 99);
    assert.equal(PRICING_RULES.deliveryGstRate, 0.05);
    assert.equal(PRICING_RULES.gigWelfareCessRate, 0.03);

    assert.equal(WAVE_RULES.minBatch, 3);
    assert.equal(WAVE_RULES.targetBatch, 4.5);
    assert.equal(WAVE_RULES.maxKitchensPerWave, 2);
    assert.equal(WAVE_RULES.maxKitchenDistanceKm, 2.0);
    assert.equal(WAVE_RULES.rackPickupWindowMinutes, 15);

    assert.equal(MESS_SKIP_RULES.messSavedInr, 65);
    assert.equal(MESS_SKIP_RULES.contractorGainInr, 35);
    assert.equal(MESS_SKIP_RULES.messFundContributionInr, 30);
    assert.equal(MESS_SKIP_RULES.brandCoFundInr, 15);
    assert.equal(MESS_SKIP_RULES.studentCreditInr, 45);
    assert.equal(MESS_SKIP_RULES.cutoffHoursBeforeMeal, 2);
    assert.equal(MESS_SKIP_RULES.maxSkipsPerMonth, 15);
    assert.equal(MESS_SKIP_RULES.creditExpiryDays, 14);
  });

  it("validates seeded sites, waves, and mess credits against frozen Zod schemas", async () => {
    const payload = await bootstrapOps("SITE-HOSTEL-B");
    assert.equal(payload.sites.length, CAMPUS_SITES.length);

    for (const site of payload.sites) {
      assert.doesNotThrow(() => CampusSiteSchema.parse(site));
    }
    for (const waveDetail of payload.waves) {
      assert.doesNotThrow(() => WaveOrderSchema.parse(waveDetail.wave));
    }
    for (const entry of payload.messSkipLedger.recentEntries) {
      assert.doesNotThrow(() => MessSkipCreditSchema.parse(entry));
    }
  });

  it("aggregateWavePrepItems sums food and Instamart quantities accurately and handles empty []", async () => {
    assert.deepEqual(aggregateWavePrepItems([], WAVE_PARTNER_RESTAURANTS), []);

    const payload = await bootstrapOps("SITE-HOSTEL-B");
    const waveB = payload.waves.find((w) => w.wave.waveId === "WAVE-HOSTEL-B-2030");
    assert.ok(waveB);

    const aggregated = aggregateWavePrepItems(waveB.orders, payload.restaurants);
    const bowl = aggregated.find((i) => i.itemId === "ITEM-ER-01");
    const dal = aggregated.find((i) => i.itemId === "ITEM-99-01");
    const roll = aggregated.find((i) => i.itemId === "ITEM-ER-02");
    const coffee = aggregated.find((i) => i.itemId === "IM-COLDCOFFEE-250");
    const ors = aggregated.find((i) => i.itemId === "IM-ORS-500");

    assert.equal(bowl?.totalQuantity, 2);
    assert.equal(bowl?.kind, "FOOD");
    assert.equal(dal?.totalQuantity, 2);
    assert.equal(roll?.totalQuantity, 1);
    assert.equal(coffee?.totalQuantity, 1);
    assert.equal(coffee?.kind, "INSTAMART");
    assert.equal(ors?.totalQuantity, 1);
    assert.equal(ors?.kind, "INSTAMART");
  });
});

describe("Standalone ops-store workflows, guards, and invariants", () => {
  it("boots WAVE-HOSTEL-B-2030 as LOCKED / PREPARING with 4 orders and cubbies 1A-1D", async () => {
    const payload = await bootstrapOps("SITE-HOSTEL-B");
    assert.equal(payload.connectionStatus, "STANDALONE_MOCK");

    const waveB = payload.waves.find((w) => w.wave.waveId === "WAVE-HOSTEL-B-2030");
    assert.ok(waveB);
    assert.equal(waveB.wave.status, "LOCKED");
    assert.equal(waveB.prepStage, "PREPARING");
    assert.equal(waveB.orders.length, 4);
    assert.deepEqual(Object.values(waveB.wave.cubbyAssignments).sort(), [
      "1A",
      "1B",
      "1C",
      "1D",
    ]);

    const rackB = payload.racks["RACK-B-01"];
    assert.ok(rackB);
    assert.equal(rackB.capacity.assigned, 4);
    assert.equal(rackB.capacity.dropped, 0);
  });

  it("enforces eco-pouch seal guardrail on DISPATCH and transitions LOCKED -> DISPATCHED -> RACK_DROPPED", async () => {
    const blockedDispatch = await transitionWave("WAVE-HOSTEL-B-2030", {
      action: "DISPATCH",
      overrideSealCheck: false,
    });
    assert.equal(blockedDispatch.ok, false);
    if (!blockedDispatch.ok) {
      assert.equal(blockedDispatch.statusCode, 409);
      assert.equal(blockedDispatch.code, "POUCHES_NOT_SEALED");
    }

    const sealAll = toggleOrderSeals("WAVE-HOSTEL-B-2030", {
      orderIds: ["ORD-B-101", "ORD-B-102", "ORD-B-103", "ORD-B-104"],
      sealed: true,
    });
    assert.equal(sealAll.ok, true);
    if (sealAll.ok) {
      assert.equal(sealAll.data.sealedOrderIds.length, 4);
    }

    const dispatched = await transitionWave("WAVE-HOSTEL-B-2030", {
      action: "DISPATCH",
      riderId: "RIDER-CAMPUS-01",
      overrideSealCheck: false,
    });
    assert.equal(dispatched.ok, true);
    if (dispatched.ok) {
      assert.equal(dispatched.data.wave.status, "DISPATCHED");
      assert.equal(dispatched.data.prepStage, "DISPATCHED");
      assert.equal(dispatched.data.metadata.riderId, "RIDER-CAMPUS-01");
    }

    const qrCheck = verifyRiderQr({
      waveId: "WAVE-HOSTEL-B-2030",
      expectedRackId: "RACK-B-01",
      scannedCode: "RACK-B-01",
    });
    assert.equal(qrCheck.ok, true);

    const dropped = await transitionWave("WAVE-HOSTEL-B-2030", {
      action: "RACK_DROP",
      riderId: "RIDER-CAMPUS-01",
      remoteDropPhotoUrl: "http://localhost:3001/images/seal-proof-4b.jpg",
      overrideSealCheck: false,
    });
    assert.equal(dropped.ok, true);
    if (dropped.ok) {
      assert.equal(dropped.data.wave.status, "RACK_DROPPED");
      assert.equal(dropped.data.prepStage, "DROPPED_IN_RACK");
      assert.equal(
        dropped.data.remoteDropPhotoUrl,
        "http://localhost:3001/images/seal-proof-4b.jpg"
      );
    }

    const afterPayload = await bootstrapOps("SITE-HOSTEL-B");
    const rackB = afterPayload.racks["RACK-B-01"];
    if (!rackB) {
      assert.fail("Expected RACK-B-01 in bootstrap racks");
    }
    assert.equal(rackB.capacity.dropped, 4);
    assert.equal(rackB.capacity.assigned, 0);
    for (const cubbyId of ["1A", "1B", "1C", "1D"]) {
      const cubby: RackCubbyRecord | undefined = rackB.cubbies.find(
        (c: RackCubbyRecord) => c.cubbyId === cubbyId
      );
      assert.equal(cubby?.status, "DROPPED");
      assert.equal(cubby?.tamperSealVerified, true);
      assert.equal(typeof cubby?.pickupDeadlineAt, "string");
    }
  });

  it("blocks overrideSealCheck bypass on DISPATCH and rejects out-of-order / duplicate transitions with 409", async () => {
    const outOfOrder = await transitionWave("WAVE-HOSTEL-B-2230", {
      action: "DISPATCH",
      overrideSealCheck: true,
    });
    assert.equal(outOfOrder.ok, false);
    if (!outOfOrder.ok) {
      assert.equal(outOfOrder.statusCode, 409);
      assert.equal(outOfOrder.code, "WAVE_NOT_LOCKED");
    }

    const overrideBlocked = await transitionWave("WAVE-HOSTEL-B-2030", {
      action: "DISPATCH",
      overrideSealCheck: true,
    });
    assert.equal(overrideBlocked.ok, false);
    if (!overrideBlocked.ok) {
      assert.equal(overrideBlocked.statusCode, 409);
      assert.equal(overrideBlocked.code, "POUCHES_NOT_SEALED");
    }

    toggleOrderSeals("WAVE-HOSTEL-B-2030", {
      orderIds: ["ORD-B-101", "ORD-B-102", "ORD-B-103", "ORD-B-104"],
      sealed: true,
    });
    const validDispatch = await transitionWave("WAVE-HOSTEL-B-2030", {
      action: "DISPATCH",
      overrideSealCheck: false,
    });
    assert.equal(validDispatch.ok, true);

    const dupDispatch = await transitionWave("WAVE-HOSTEL-B-2030", {
      action: "DISPATCH",
      overrideSealCheck: false,
    });
    assert.equal(dupDispatch.ok, false);
    if (!dupDispatch.ok) {
      assert.equal(dupDispatch.statusCode, 409);
      assert.equal(dupDispatch.code, "WAVE_NOT_LOCKED");
    }

    const dupLock = await transitionWave("WAVE-HOSTEL-B-2030", {
      action: "LOCK",
      overrideSealCheck: false,
    });
    assert.equal(dupLock.ok, false);
    if (!dupLock.ok) {
      assert.equal(dupLock.statusCode, 409);
      assert.equal(dupLock.code, "WAVE_NOT_OPEN");
    }

    const prematureDrop = await transitionWave("WAVE-HOSTEL-B-2230", {
      action: "RACK_DROP",
      overrideSealCheck: false,
    });
    assert.equal(prematureDrop.ok, false);
    if (!prematureDrop.ok) {
      assert.equal(prematureDrop.statusCode, 409);
      assert.equal(prematureDrop.code, "WAVE_NOT_DISPATCHED");
    }

    const openToLocked = await transitionWave("WAVE-HOSTEL-B-2230", {
      action: "LOCK",
      overrideSealCheck: false,
    });
    assert.equal(openToLocked.ok, true);
    if (openToLocked.ok) {
      assert.equal(openToLocked.data.wave.status, "LOCKED");
      assert.equal(openToLocked.data.prepStage, "PREPARING");
      assert.equal(Object.keys(openToLocked.data.wave.cubbyAssignments).length, 3);
    }
  });

  it("handles empty wave WAVE-PG-NORTH-0000 cleanly without NaN and blocks LOCK (< 3 orders)", async () => {
    const payload = await bootstrapOps("SITE-PG-NORTH");
    const emptyWave = payload.waves.find(
      (w) => w.wave.waveId === "WAVE-PG-NORTH-0000"
    );
    assert.ok(emptyWave);
    assert.equal(emptyWave.orders.length, 0);
    assert.equal(
      aggregateWavePrepItems(emptyWave.orders, payload.restaurants).length,
      0
    );

    assert.equal(Number.isFinite(payload.eatRightWellness.avgEatRightScore), true);
    assert.equal(
      Number.isFinite(payload.eatRightWellness.avgProteinGramsPerOrder),
      true
    );
    assert.equal(
      Number.isFinite(payload.gateCongestion.headlineBikeReductionPercent),
      true
    );

    const lockEmpty = await transitionWave("WAVE-PG-NORTH-0000", {
      action: "LOCK",
      overrideSealCheck: false,
    });
    assert.equal(lockEmpty.ok, false);
    if (!lockEmpty.ok) {
      assert.equal(lockEmpty.statusCode, 409);
      assert.equal(lockEmpty.code, "INSUFFICIENT_ORDERS");
    }
  });

  it("validates Gate Rack QR codes and CPSEAL tokens (accepts valid, rejects mismatch/malformed)", async () => {
    const payload = await bootstrapOps("SITE-HOSTEL-B");
    const rackB = payload.racks["RACK-B-01"];
    const validSeal = rackB?.cubbies.find((c) => c.cubbyId === "1A")?.qrSealToken;
    assert.ok(validSeal && validSeal.startsWith("CPSEAL."));

    toggleOrderSeals("WAVE-HOSTEL-B-2030", {
      orderIds: ["ORD-B-101", "ORD-B-102", "ORD-B-103", "ORD-B-104"],
      sealed: true,
    });
    const disp = await transitionWave("WAVE-HOSTEL-B-2030", {
      action: "DISPATCH",
      riderId: "RIDER-CAMPUS-01",
      overrideSealCheck: false,
    });
    assert.equal(disp.ok, true);

    const mismatch = verifyRiderQr({
      waveId: "WAVE-HOSTEL-B-2030",
      expectedRackId: "RACK-B-01",
      scannedCode: "RACK-A-01",
    });
    assert.equal(mismatch.ok, false);
    if (!mismatch.ok) {
      assert.equal(mismatch.statusCode, 403);
      assert.equal(mismatch.code, "RACK_QR_MISMATCH");
    }

    const malformed = verifyRiderQr({
      waveId: "WAVE-HOSTEL-B-2030",
      expectedRackId: "RACK-B-01",
      scannedCode: "NOT-A-VALID-QR",
    });
    assert.equal(malformed.ok, false);
    if (!malformed.ok) {
      assert.equal(malformed.statusCode, 400);
      assert.equal(malformed.code, "INVALID_QR_CODE");
    }

    const badSeal = verifyRiderQr({
      waveId: "WAVE-HOSTEL-B-2030",
      expectedRackId: "RACK-B-01",
      scannedCode: "CPSEAL.not-valid-parts",
    });
    assert.equal(badSeal.ok, false);
    if (!badSeal.ok) {
      assert.equal(badSeal.statusCode, 400);
      assert.equal(badSeal.code, "INVALID_SEAL_TOKEN");
    }

    const okRaw = verifyRiderQr({
      waveId: "WAVE-HOSTEL-B-2030",
      expectedRackId: "RACK-B-01",
      scannedCode: "RACK-B-01",
    });
    assert.equal(okRaw.ok, true);
    if (okRaw.ok) assert.equal(okRaw.data.method, "RACK_ID");

    const okUri = verifyRiderQr({
      waveId: "WAVE-HOSTEL-B-2030",
      expectedRackId: "RACK-B-01",
      scannedCode: "campus-pulse://rack/RACK-B-01",
    });
    assert.equal(okUri.ok, true);
    if (okUri.ok) assert.equal(okUri.data.method, "RACK_URI");

    const okSeal = verifyRiderQr({
      waveId: "WAVE-HOSTEL-B-2030",
      expectedRackId: "RACK-B-01",
      scannedCode: validSeal,
    });
    assert.equal(okSeal.ok, true);
    if (okSeal.ok) assert.equal(okSeal.data.method, "SEAL_TOKEN");
  });

  it("verifies R2 & R3 invariant metrics and interactive 3P sponsor slot toggle", async () => {
    const payload = await bootstrapOps("SITE-HOSTEL-B");

    // R2: Rider Earnings invariants
    assert.equal(payload.riderEarnings.campusPulse.netHourlyInr, 102.9);
    assert.equal(payload.riderEarnings.campusPulse.upliftPercent, 37.1);
    assert.equal(payload.riderEarnings.campusPulse.waitMinutesPerOrder, 1.1);
    assert.equal(payload.riderEarnings.campusPulse.waitReductionPercent, 90);
    assert.equal(payload.riderEarnings.soloBaseline.netHourlyInr, 75);

    // R3: Gate Congestion (~78% bike reduction)
    assert.equal(payload.gateCongestion.headlineBikeReductionPercent, 78);

    // R3: Mess-Skip Ledger (65 / 35 / 30 / 15 / 45)
    assert.equal(payload.messSkipLedger.rules.messSavedInr, 65);
    assert.equal(payload.messSkipLedger.rules.contractorGainInr, 35);
    assert.equal(payload.messSkipLedger.rules.messFundContributionInr, 30);
    assert.equal(payload.messSkipLedger.rules.brandCoFundInr, 15);
    assert.equal(payload.messSkipLedger.rules.studentCreditInr, 45);
    assert.equal(
      payload.messSkipLedger.totalContractorProfitDailyInr,
      payload.messSkipLedger.dailyTotalHeadcount * 35
    );
    const pgHostel = payload.messSkipLedger.hostels.find(
      (h) => h.hostelId === "SITE-PG-NORTH"
    );
    assert.equal(pgHostel?.eligible, false);
    assert.equal(pgHostel?.dailySkipHeadcount, 0);

    // R3: 3P Brand Wrap (Rs 50,000 rack capex + interactive slot toggle)
    assert.equal(payload.sponsorCapex.rackCapexTargetInr, 50000);
    assert.equal(payload.sponsorCapex.activeSlotCount, 3);
    assert.equal(payload.sponsorCapex.totalMonthlyCommitmentsInr, 50000);
    assert.equal(payload.sponsorCapex.capexRecoveryPercent, 100);

    const reserved = toggleSponsorSlot({
      slotId: "WRAP-PG-EXT",
      status: "ACTIVE",
      brandName: "Red Bull Campus Drop",
    });
    assert.equal(reserved.ok, true);
    if (reserved.ok) {
      assert.equal(reserved.data.activeSlotCount, 4);
      assert.equal(reserved.data.totalMonthlyCommitmentsInr, 65000);
      assert.equal(reserved.data.capexRecoveryPercent, 100);
      const pgSlot = reserved.data.slots.find((s) => s.slotId === "WRAP-PG-EXT");
      assert.equal(pgSlot?.status, "ACTIVE");
      assert.equal(pgSlot?.brandName, "Red Bull Campus Drop");
    }

    const reset = resetOpsStore();
    assert.equal(reset.sponsorCapex.activeSlotCount, 3);
  });
});
