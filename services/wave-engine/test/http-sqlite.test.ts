import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createWaveEngineApp } from "../src/app.js";
import { readWaveEngineConfig } from "../src/config.js";
import { createWaveEngineStore } from "../src/store/index.js";

describe("HTTP API & SQLite persistence integration", () => {
  it("serves all Phase 1 REST endpoints over HTTP with SQLite persistence and Instamart min-cart enforcement", async () => {
    const tempDir = mkdtempSync(join(tmpdir(), "campus-pulse-sqlite-"));
    const dbPath = join(tempDir, "test.sqlite");
    const config = readWaveEngineConfig({
      SWIGGY_MCP_MODE: "mock",
      WAVE_ENGINE_STORE: "sqlite",
      WAVE_ENGINE_DB_PATH: dbPath,
      WAVE_ENGINE_SEAL_SECRET: "integration-test-secret",
      WAVE_ENGINE_SEED_DEMO: "false",
    });

    const repo = await createWaveEngineStore("sqlite", dbPath);
    const { app } = createWaveEngineApp(repo, config);
    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      const healthRes = await fetch(`${base}/health`);
      assert.equal(healthRes.status, 200);
      const health = (await healthRes.json()) as { status: string; mode: string; store: string };
      assert.equal(health.status, "ok");
      assert.equal(health.mode, "mock");
      assert.equal(health.store, "sqlite");

      const sitesRes = await fetch(`${base}/sites`);
      assert.equal(sitesRes.status, 200);
      const sitesJson = (await sitesRes.json()) as { sites: Array<{ siteId: string }> };
      assert.ok(sitesJson.sites.some((s) => s.siteId === "SITE-HOSTEL-B"));

      // Instamart cart below Rs 99 must fail with 400
      const badJoin = await fetch(`${base}/waves/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteId: "SITE-HOSTEL-B",
          windowTime: "13:00",
          windowDate: "2026-12-21",
          studentId: "STU-301",
          restaurantId: "REST-EATRIGHT-01",
          items: [{ itemId: "ITEM-ER-01", name: "Bowl", quantity: 1, unitPriceInr: 149 }],
          instamartItems: [{ skuId: "IM-MAGGI-4PK", quantity: 1 }], // Rs 56 < Rs 99
          joinedAt: "2026-12-21T12:46:00.000+05:30",
        }),
      });
      assert.equal(badJoin.status, 400);
      const badBody = (await badJoin.json()) as { error: { code: string } };
      assert.equal(badBody.error.code, "INSTAMART_MIN_CART_NOT_MET");

      // Valid Instamart Rs 99 add-on succeeds
      const okJoin = await fetch(`${base}/waves/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteId: "SITE-HOSTEL-B",
          windowTime: "13:00",
          windowDate: "2026-12-21",
          studentId: "STU-301",
          restaurantId: "REST-EATRIGHT-01",
          items: [{ itemId: "ITEM-ER-01", name: "Bowl", quantity: 1, unitPriceInr: 149 }],
          instamartItems: [{ skuId: "IM-COLDCOFFEE-250", quantity: 2 }], // Rs 118 >= Rs 99 min cart
          joinedAt: "2026-12-21T12:46:00.000+05:30",
        }),
      });
      assert.equal(okJoin.status, 201);
      const okBody = (await okJoin.json()) as { wave: { waveId: string } };

      const activeRes = await fetch(`${base}/waves/SITE-HOSTEL-B/active?now=2026-12-21T12:50:00.000%2B05:30`);
      assert.equal(activeRes.status, 200);
      const activeJson = (await activeRes.json()) as { activeWaves: Array<{ waveId: string }> };
      assert.ok(activeJson.activeWaves.some((w) => w.waveId === okBody.wave.waveId));

      // Mess-skip via HTTP
      const skipRes = await fetch(`${base}/mess/skip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: "STU-301",
          hostelId: "SITE-HOSTEL-B",
          mealSlot: "DINNER",
          mealDate: "2026-12-21",
          mealStartsAt: "2026-12-21T20:00:00.000+05:30",
          skippedAt: "2026-12-21T16:30:00.000+05:30",
        }),
      });
      assert.equal(skipRes.status, 201);

      const creditsRes = await fetch(`${base}/mess/credits/STU-301?month=2026-12&now=2026-12-21T17:00:00.000%2B05:30`);
      assert.equal(creditsRes.status, 200);
      const creditsJson = (await creditsRes.json()) as { availableBalanceInr: number };
      assert.equal(creditsJson.availableBalanceInr, 45);
    } finally {
      server.close();
      repo.close();
    }

    // Reopen SQLite file to verify persistence across process restarts
    const reopened = await createWaveEngineStore("sqlite", dbPath);
    try {
      const persistedWaves = reopened.listWavesBySite("SITE-HOSTEL-B");
      assert.equal(persistedWaves.length, 1);
      const persistedCredits = reopened.listMessSkipCreditsByStudent("STU-301");
      assert.equal(persistedCredits.length, 1);
      assert.equal(persistedCredits[0]?.studentCreditInr, 45);
    } finally {
      reopened.close();
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
