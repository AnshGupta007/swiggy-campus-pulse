import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import {
  BRAND_COLORS,
  CampusSiteSchema,
  HealthResponseSchema,
  MessSkipCreditSchema,
  PRICING_RULES,
  SquadSplitSessionSchema,
  WaveOrderSchema,
} from "@campus-pulse/contracts";
import { loadConfig, loadDotEnv, type AnalyticsConfig } from "../src/config.js";
import { createAnalyticsServer } from "../src/server.js";
import type {
  CrtPilotReport,
  DataSourceMode,
  ExamNightSeedPayload,
  LiveUpstreamStatus,
  SensitivityReport,
  UnitEconomicsReport,
} from "../src/types.js";

interface HealthPayload {
  status: "ok";
  mode: "mock" | "live";
  dataSource: DataSourceMode;
  upstream: LiveUpstreamStatus | null;
}

interface ErrorPayload {
  error: {
    code: string;
    message: string;
  };
}

async function readJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

function makeConfig(overrides: Partial<AnalyticsConfig> = {}): AnalyticsConfig {
  return {
    port: 0,
    host: "127.0.0.1",
    mode: "mock",
    waveEngineUrl: "http://127.0.0.1:4001",
    mcpOrchUrl: "http://127.0.0.1:4002",
    upstreamTimeoutMs: 500,
    corsOrigin: "*",
    ...overrides,
  };
}

async function startTestServer(
  config: AnalyticsConfig,
  fetchFn?: typeof fetch
): Promise<{ server: Server; baseUrl: string }> {
  const server = createAnalyticsServer(config, fetchFn ? { fetchFn } : {});
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

async function closeServer(server: Server | null): Promise<void> {
  if (!server) return;
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe("Analytics HTTP Server, Exam-Night Seeder & Mode Switch", () => {
  let activeServer: Server | null = null;

  afterEach(async () => {
    await closeServer(activeServer);
    activeServer = null;
  });

  it("loads config and .env with ANALYTICS_PORT precedence, SWIGGY_MCP_BASE_URL fallback, and fail-fast validation", () => {
    const defaults = loadConfig({});
    assert.equal(defaults.port, 4003);
    assert.equal(defaults.mode, "mock");
    assert.equal(defaults.mcpOrchUrl, "http://127.0.0.1:4002");

    // ANALYTICS_PORT takes precedence over PORT; SWIGGY_MCP_BASE_URL fallback when MCP_ORCH_URL unset
    const precedence = loadConfig({
      PORT: "4001",
      ANALYTICS_PORT: "4003",
      SWIGGY_MCP_MODE: "live",
      SWIGGY_MCP_BASE_URL: "http://127.0.0.1:4999/",
    });
    assert.equal(precedence.port, 4003);
    assert.equal(precedence.mode, "live");
    assert.equal(precedence.mcpOrchUrl, "http://127.0.0.1:4999");

    // MCP_ORCH_URL overrides SWIGGY_MCP_BASE_URL
    const explicitMcp = loadConfig({
      MCP_ORCH_URL: "http://127.0.0.1:4555",
      SWIGGY_MCP_BASE_URL: "http://127.0.0.1:4999",
    });
    assert.equal(explicitMcp.mcpOrchUrl, "http://127.0.0.1:4555");

    // loadDotEnv reads .env without overwriting pre-existing keys
    const tempDir = mkdtempSync(join(tmpdir(), "analytics-env-test-"));
    try {
      writeFileSync(
        join(tempDir, ".env"),
        "ANALYTICS_PORT=4099\nSWIGGY_MCP_MODE=live\nSWIGGY_MCP_BASE_URL=http://127.0.0.1:4888\n",
        "utf8"
      );
      const targetEnv: NodeJS.ProcessEnv = {
        ANALYTICS_PORT: "4123",
      };
      loadDotEnv(tempDir, targetEnv);
      assert.equal(targetEnv.ANALYTICS_PORT, "4123");
      assert.equal(targetEnv.SWIGGY_MCP_MODE, "live");
      assert.equal(targetEnv.SWIGGY_MCP_BASE_URL, "http://127.0.0.1:4888");
      const loadedFromDotEnv = loadConfig(targetEnv);
      assert.equal(loadedFromDotEnv.port, 4123);
      assert.equal(loadedFromDotEnv.mode, "live");
      assert.equal(loadedFromDotEnv.mcpOrchUrl, "http://127.0.0.1:4888");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }

    // Fail-fast on invalid env vars
    for (const badEnv of [
      { SWIGGY_MCP_MODE: "staging" },
      { ANALYTICS_PORT: "0" },
      { ANALYTICS_PORT: "65536" },
      { PORT: "abc" },
      { UPSTREAM_TIMEOUT_MS: "0" },
      { UPSTREAM_TIMEOUT_MS: "-10" },
      { UPSTREAM_TIMEOUT_MS: "fast" },
    ]) {
      assert.throws(() => loadConfig(badEnv));
    }
  });

  it("serves all GET/POST endpoints and /analytics HTML UI offline in mock mode with zero fetch calls", async () => {
    let fetchCalls = 0;
    const forbiddenFetch: typeof fetch = async () => {
      fetchCalls++;
      throw new Error("Unexpected outbound fetch in mock mode");
    };

    const started = await startTestServer(makeConfig({ mode: "mock" }), forbiddenFetch);
    activeServer = started.server;

    // GET /health
    const healthRes = await fetch(`${started.baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = await readJson<HealthPayload>(healthRes);
    HealthResponseSchema.parse(health);
    assert.equal(health.mode, "mock");
    assert.equal(health.dataSource, "mock");
    assert.equal(health.upstream, null);

    // GET /metrics/unit-economics
    const ueRes = await fetch(`${started.baseUrl}/metrics/unit-economics`);
    assert.equal(ueRes.status, 200);
    const ue = await readJson<UnitEconomicsReport>(ueRes);
    assert.equal(ue.dataSource, "mock");
    assert.equal(ue.upstream, null);
    assert.equal(ue.channels.length, 5);

    // GET /metrics/sensitivity (with empty query param default & valid override)
    const sensEmptyRes = await fetch(
      `${started.baseUrl}/metrics/sensitivity?cannibalizationHaircut=&batchSize=5.0`
    );
    assert.equal(sensEmptyRes.status, 200);
    const sens = await readJson<SensitivityReport>(sensEmptyRes);
    assert.equal(sens.inputs.cannibalizationHaircut, 0.25);
    assert.equal(sens.inputs.batchSize, 5.0);

    // GET /metrics/sensitivity invalid query -> 400 VALIDATION_ERROR
    const sensBadRes = await fetch(`${started.baseUrl}/metrics/sensitivity?aovInr=bad`);
    assert.equal(sensBadRes.status, 400);
    assert.equal((await readJson<ErrorPayload>(sensBadRes)).error.code, "VALIDATION_ERROR");

    // GET /pilot/crt
    const crtRes = await fetch(`${started.baseUrl}/pilot/crt?icc=0`);
    assert.equal(crtRes.status, 200);
    const crt = await readJson<CrtPilotReport>(crtRes);
    assert.equal(crt.power.designEffect, 1);
    assert.equal(crt.allGatesPassed, true);

    const crtInvalidRes = await fetch(`${started.baseUrl}/pilot/crt?scenario=bogus`);
    assert.equal(crtInvalidRes.status, 400);
    assert.equal((await readJson<ErrorPayload>(crtInvalidRes)).error.code, "VALIDATION_ERROR");

    // GET /analytics HTML UI
    const uiRes = await fetch(`${started.baseUrl}/analytics`);
    assert.equal(uiRes.status, 200);
    assert.match(uiRes.headers.get("content-type") ?? "", /text\/html/);
    const html = await uiRes.text();
    assert.ok(html.includes(BRAND_COLORS.swiggyOrange));
    assert.ok(html.includes(BRAND_COLORS.charcoal));
    assert.ok(html.includes("/metrics/unit-economics"));
    assert.ok(html.includes("/pilot/crt"));
    assert.ok(html.includes("/demo/seed-exam-night"));
    assert.ok(html.includes("seed-exam-btn"));

    // GET / -> 302 redirect to /analytics
    const rootRes = await fetch(`${started.baseUrl}/`, { redirect: "manual" });
    assert.equal(rootRes.status, 302);
    assert.equal(rootRes.headers.get("location"), "/analytics");

    assert.equal(fetchCalls, 0);
  });

  it("validates POST /demo/seed-exam-night determinism, contracts, empty vs malformed JSON, and Exam-Night values", async () => {
    const started = await startTestServer(makeConfig({ mode: "mock" }));
    activeServer = started.server;

    const r1 = await fetch(`${started.baseUrl}/demo/seed-exam-night`, { method: "POST" });
    assert.equal(r1.status, 200);
    const p1 = await readJson<ExamNightSeedPayload>(r1);

    const r2 = await fetch(`${started.baseUrl}/demo/seed-exam-night`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ trigger: "ui-click" }),
    });
    assert.equal(r2.status, 200);
    const p2 = await readJson<ExamNightSeedPayload>(r2);

    // Deterministic across repeated calls
    assert.deepEqual(p1, p2);

    // Strict @campus-pulse/contracts Zod validation
    const site = CampusSiteSchema.parse(p1.site);
    assert.ok(site.activeWaveWindows.includes("23:15"));
    const waveLocked = WaveOrderSchema.parse(p1.waveLocked);
    const waveCompleted = WaveOrderSchema.parse(p1.waveCompleted);
    const squadSplit = SquadSplitSessionSchema.parse(p1.squadSplit);
    assert.ok(p1.messSkipCredits.length >= 2);
    for (const credit of p1.messSkipCredits) {
      MessSkipCreditSchema.parse(credit);
    }

    // 4/5 orders locked -> 5th friend joins -> Rs 200.15 UPI split -> 5-min Cubby #4B -> Weekend Scenes+Dineout DineCash (50)
    assert.equal(waveLocked.status, "LOCKED");
    assert.equal(waveLocked.ordersCount, 4);

    assert.equal(waveCompleted.status, "RACK_DROPPED");
    assert.equal(waveCompleted.ordersCount, 5);
    assert.equal(waveCompleted.cubbyAssignments["ORD-EXAM-05"], "4B");

    assert.equal(squadSplit.members.length, 4);
    for (const member of squadSplit.members) {
      assert.equal(member.shareInr, 200.15);
      assert.equal(member.upiStatus, "PAID");
    }
    assert.equal(squadSplit.totalAmountInr, 800.6);
    assert.equal(squadSplit.dineCashEarned, 40);
    assert.equal(
      squadSplit.dineCashEarned,
      4 * PRICING_RULES.dineCashEarnedPerOrderInr
    );

    assert.equal(p1.rackDrop.fifthFriendOrderId, "ORD-EXAM-05");
    assert.equal(p1.rackDrop.cubbyId, "4B");
    assert.equal(p1.rackDrop.dropDurationMinutes, 5);
    assert.equal(p1.rackDrop.tamperSealVerified, true);

    assert.match(p1.weekendRedemption.platform, /Scenes/i);
    assert.match(p1.weekendRedemption.platform, /Dineout/i);
    assert.equal(p1.weekendRedemption.dineCashEarnedWaveInr, 50);
    assert.equal(p1.weekendRedemption.dineCashRedeemedInr, 50);
    assert.equal(p1.weekendRedemption.status, "REDEEMED");

    // Malformed JSON -> 400 VALIDATION_ERROR
    const badJsonRes = await fetch(`${started.baseUrl}/demo/seed-exam-night`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad-json",
    });
    assert.equal(badJsonRes.status, 400);
    assert.equal((await readJson<ErrorPayload>(badJsonRes)).error.code, "VALIDATION_ERROR");

    // Non-object JSON body -> 400 VALIDATION_ERROR
    const nonObjectRes = await fetch(`${started.baseUrl}/demo/seed-exam-night`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify([1, 2, 3]),
    });
    assert.equal(nonObjectRes.status, 400);
    assert.equal((await readJson<ErrorPayload>(nonObjectRes)).error.code, "VALIDATION_ERROR");
  });

  it("handles OPTIONS CORS preflight, 405 METHOD_NOT_ALLOWED with Allow, and 404 ROUTE_NOT_FOUND", async () => {
    const started = await startTestServer(makeConfig({ corsOrigin: "http://localhost:3000" }));
    activeServer = started.server;

    const optRes = await fetch(`${started.baseUrl}/metrics/unit-economics`, {
      method: "OPTIONS",
    });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get("access-control-allow-origin"), "http://localhost:3000");
    assert.match(optRes.headers.get("access-control-allow-methods") ?? "", /GET/);
    assert.match(optRes.headers.get("access-control-allow-methods") ?? "", /POST/);
    assert.match(optRes.headers.get("access-control-allow-headers") ?? "", /Content-Type/);

    const methodNotAllowedRes = await fetch(`${started.baseUrl}/pilot/crt`, {
      method: "POST",
    });
    assert.equal(methodNotAllowedRes.status, 405);
    assert.match(methodNotAllowedRes.headers.get("allow") ?? "", /GET/);
    assert.equal(
      (await readJson<ErrorPayload>(methodNotAllowedRes)).error.code,
      "METHOD_NOT_ALLOWED"
    );

    const notFoundRes = await fetch(`${started.baseUrl}/unknown-route`);
    assert.equal(notFoundRes.status, 404);
    assert.equal((await readJson<ErrorPayload>(notFoundRes)).error.code, "ROUTE_NOT_FOUND");
  });

  it("supports SWIGGY_MCP_MODE=live with all-reachable, partial failure, and malformed 200 JSON fallback", async () => {
    // 1. All reachable -> dataSource: "live"
    const allReachableFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/health")) {
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/sites")) {
        return new Response(JSON.stringify([{ siteId: "SITE-1" }, { siteId: "SITE-2" }, { siteId: "SITE-3" }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    };

    const s1 = await startTestServer(makeConfig({ mode: "live" }), allReachableFetch);
    activeServer = s1.server;
    const h1 = await readJson<HealthPayload>(await fetch(`${s1.baseUrl}/health`));
    assert.equal(h1.mode, "live");
    assert.equal(h1.dataSource, "live");
    assert.equal(h1.upstream?.allReachable, true);
    assert.equal(h1.upstream?.waveEngineHealth.ok, true);
    assert.equal(h1.upstream?.waveEngineHealth.status, 200);
    assert.equal(h1.upstream?.waveEngineSites.ok, true);
    assert.equal(h1.upstream?.waveEngineSites.siteCount, 3);
    assert.equal(h1.upstream?.mcpOrchHealth.ok, true);
    await closeServer(activeServer);
    activeServer = null;

    // 2. Partial failure (waveEngine up, mcpOrch returns 503) -> mock-fallback with per-upstream details
    const partialFailFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "http://127.0.0.1:4001/health") {
        return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
      }
      if (url === "http://127.0.0.1:4001/sites") {
        return new Response(JSON.stringify({ sites: [{ siteId: "S1" }, { siteId: "S2" }] }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ status: "down" }), { status: 503 });
    };

    const s2 = await startTestServer(makeConfig({ mode: "live" }), partialFailFetch);
    activeServer = s2.server;
    const h2 = await readJson<HealthPayload>(await fetch(`${s2.baseUrl}/health`));
    assert.equal(h2.dataSource, "mock-fallback");
    assert.equal(h2.upstream?.allReachable, false);
    assert.equal(h2.upstream?.waveEngineHealth.ok, true);
    assert.equal(h2.upstream?.waveEngineHealth.status, 200);
    assert.equal(h2.upstream?.waveEngineSites.ok, true);
    assert.equal(h2.upstream?.waveEngineSites.siteCount, 2);
    assert.equal(h2.upstream?.mcpOrchHealth.ok, false);
    assert.equal(h2.upstream?.mcpOrchHealth.status, 503);
    await closeServer(activeServer);
    activeServer = null;

    // 3. Malformed HTTP 200 JSON -> mock-fallback without 500
    const malformed200Fetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "http://127.0.0.1:4001/health") {
        return new Response("not-valid-json{{{", { status: 200 });
      }
      if (url === "http://127.0.0.1:4001/sites") {
        return new Response(JSON.stringify({ unexpected: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
    };

    const s3 = await startTestServer(makeConfig({ mode: "live" }), malformed200Fetch);
    activeServer = s3.server;
    const h3Res = await fetch(`${s3.baseUrl}/health`);
    assert.equal(h3Res.status, 200);
    const h3 = await readJson<HealthPayload>(h3Res);
    assert.equal(h3.dataSource, "mock-fallback");
    assert.equal(h3.upstream?.allReachable, false);
    assert.equal(h3.upstream?.waveEngineHealth.ok, false);
    assert.equal(h3.upstream?.waveEngineHealth.status, 200);
    assert.equal(h3.upstream?.waveEngineHealth.error, "INVALID_JSON");
    assert.equal(h3.upstream?.waveEngineSites.ok, false);
    assert.equal(h3.upstream?.waveEngineSites.status, 200);
    assert.equal(h3.upstream?.waveEngineSites.siteCount, null);
    assert.equal(h3.upstream?.waveEngineSites.error, "INVALID_SHAPE");
    assert.equal(h3.upstream?.mcpOrchHealth.ok, true);
  });
});
