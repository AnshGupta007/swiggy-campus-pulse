import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CampusSiteSchema,
  MESS_SKIP_RULES,
  MessSkipCreditSchema,
  PRICING_RULES,
  SquadSplitSessionSchema,
  WaveOrderSchema,
} from "@campus-pulse/contracts";
import { seedExamNightScenario } from "../src/services/exam-night-seeder.js";

describe("1-Click Exam-Night Demo Scenario Seeder", () => {
  it("outputs identical deterministic JSON across repeated invocations", () => {
    const first = seedExamNightScenario();
    const second = seedExamNightScenario();
    assert.deepEqual(first, second);
  });

  it("conforms strictly to frozen /packages/contracts Zod schemas", () => {
    const payload = seedExamNightScenario();

    assert.doesNotThrow(() => CampusSiteSchema.parse(payload.site));
    assert.doesNotThrow(() => WaveOrderSchema.parse(payload.waveLocked));
    assert.doesNotThrow(() => WaveOrderSchema.parse(payload.waveCompleted));
    assert.doesNotThrow(() => SquadSplitSessionSchema.parse(payload.squadSplit));

    assert.ok(payload.messSkipCredits.length >= 2);
    for (const credit of payload.messSkipCredits) {
      const parsed = MessSkipCreditSchema.parse(credit);
      assert.equal(parsed.messSavedInr, MESS_SKIP_RULES.messSavedInr);
      assert.equal(parsed.contractorGainInr, MESS_SKIP_RULES.contractorGainInr);
      assert.equal(parsed.studentCreditInr, MESS_SKIP_RULES.studentCreditInr);
    }
  });

  it("encodes the complete 11:15 PM Block B Exam-Night Wave narrative", () => {
    const payload = seedExamNightScenario();

    assert.equal(payload.scenarioId, "EXAM-NIGHT-BLOCK-B-2315");
    assert.equal(payload.site.siteId, "SITE-HOSTEL-B");
    assert.equal(payload.site.gateRackId, "RACK-B-01");
    assert.equal(payload.waveLocked.windowTime, "23:15");
    assert.equal(payload.waveLocked.status, "LOCKED");
    assert.equal(payload.waveLocked.ordersCount, 4);

    assert.equal(payload.waveCompleted.status, "RACK_DROPPED");
    assert.equal(payload.waveCompleted.ordersCount, 5);
    assert.equal(payload.waveCompleted.cubbyAssignments["ORD-EXAM-05"], "4B");

    // Rs 200.15 UPI split across 4 paid members = Rs 800.60
    assert.equal(payload.squadSplit.members.length, 4);
    for (const member of payload.squadSplit.members) {
      assert.equal(member.shareInr, 200.15);
      assert.equal(member.upiStatus, "PAID");
    }
    assert.equal(payload.squadSplit.totalAmountInr, 800.6);
    assert.equal(
      payload.squadSplit.dineCashEarned,
      4 * PRICING_RULES.dineCashEarnedPerOrderInr
    );

    // 5-minute Cubby #4B drop
    assert.equal(payload.rackDrop.cubbyId, "4B");
    assert.equal(payload.rackDrop.dropDurationMinutes, 5);
    assert.equal(payload.rackDrop.tamperSealVerified, true);

    // Weekend Scenes + Dineout DineCash redemption
    assert.match(payload.weekendRedemption.platform, /Scenes/i);
    assert.match(payload.weekendRedemption.platform, /Dineout/i);
    assert.equal(
      payload.weekendRedemption.dineCashEarnedWaveInr,
      5 * PRICING_RULES.dineCashEarnedPerOrderInr
    );
    assert.equal(
      payload.weekendRedemption.netPayableInr,
      payload.weekendRedemption.baseBillInr - payload.weekendRedemption.dineCashRedeemedInr
    );
    assert.equal(payload.weekendRedemption.status, "REDEEMED");

    // 5-step chronological timeline
    assert.equal(payload.timeline.length, 5);
    assert.deepEqual(
      payload.timeline.map((t) => t.step),
      [1, 2, 3, 4, 5]
    );
  });
});
