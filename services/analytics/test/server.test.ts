import assert from "node:assert/strict";
import type { Server } from "node:http";
import { afterEach, describe, it } from "node:test";
import {
  BRAND_COLORS,
  CampusSiteSchema,
  HealthResponseSchema,
  MessSkipCreditSchema,
  SquadSplitSessionSchema,
  WaveOrderSchema,
} from "@campus-pulse/contracts";
import { loadConfig, type AnalyticsConfig } from "../src/config.js";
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

describe("Phase 5 Analytics HTTP Server & Mode Switch", () => {
  let activeServer: Server | null = null;

  afterEach(async () => {
    await closeServer(activeServer);
    activeServer = null;
  });

  it("loads defaults and validates SWIGGY_MCP_MODE and port env vars", () => {
    const def = loadConfig({});
    assert.equal(def.port, 4003);
    assert.equal(def.mode, "mock");

    const live = loadConfig({ SWIGGY_MCP_MODE: "LIVE", ANALYTICS_PORT: "4103" });
    assert.equal(live.port, 4103);
    assert.equal(live.mode, "live");

    assert.throws(() => loadConfig({ SWIGGY_MCP_MODE: "invalid" }));
    assert.throws(() => loadConfig({ ANALYTICS_PORT: "99999" }));
    assert.throws(() => loadConfig({ UPSTREAM_TIMEOUT_MS: "0" }));
  });

  it("serves all core endpoints offline in mock mode with zero outbound fetch calls", async () => {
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
    const healthJson = await readJson<HealthPayload>(healthRes);
    HealthResponseSchema.parse(healthJson);
    assert.equal(healthJson.mode, "mock");
    assert.equal(healthJson.dataSource, "mock");
    assert.equal(healthJson.upstream, null);

    // GET /metrics/unit-economics
    const ueRes = await fetch(`${started.baseUrl}/metrics/unit-economics`);
    assert.equal(ueRes.status, 200);
    const ueJson = await readJson<UnitEconomicsReport>(ueRes);
    assert.equal(ueJson.dataSource, "mock");
    assert.equal(ueJson.channels.length, 5);
    assert.ok(Math.abs(ueJson.threeYearModel.years[2]!.netGovCr - 4715.6) < 23);

    // GET /metrics/sensitivity
    const sensRes = await fetch(
      `${started.baseUrl}/metrics/sensitivity?batchSize=5.0&activeMonths=11`
    );
    assert.equal(sensRes.status, 200);
    const sensJson = await readJson<SensitivityReport>(sensRes);
    assert.equal(sensJson.inputs.batchSize, 5.0);
    assert.equal(sensJson.inputs.activeMonths, 11);
    assert.ok(sensJson.deltas.campusWaveCmInr > 0);

    // GET /pilot/crt
    const crtRes = await fetch(`${started.baseUrl}/pilot/crt`);
    assert.equal(crtRes.status, 200);
    const crtJson = await readJson<CrtPilotReport>(crtRes);
    assert.equal(crtJson.allGatesPassed, true);
    assert.ok(crtJson.power.statisticalPowerPct > 80);

    const crtFailRes = await fetch(`${started.baseUrl}/pilot/crt?scenario=fail-demo`);
    assert.equal(crtFailRes.status, 200);
    const crtFailJson = await readJson<CrtPilotReport>(crtFailRes);
    assert.equal(crtFailJson.allGatesPassed, false);

    // POST /demo/seed-exam-night (empty body and JSON body)
    const seedRes = await fetch(`${started.baseUrl}/demo/seed-exam-night`, {
      method: "POST",
    });
    assert.equal(seedRes.status, 200);
    const seedJson = await readJson<ExamNightSeedPayload>(seedRes);
    CampusSiteSchema.parse(seedJson.site);
    WaveOrderSchema.parse(seedJson.waveLocked);
    WaveOrderSchema.parse(seedJson.waveCompleted);
    SquadSplitSessionSchema.parse(seedJson.squadSplit);
    for (const c of seedJson.messSkipCredits) MessSkipCreditSchema.parse(c);

    // GET /analytics HTML UI
    const uiRes = await fetch(`${started.baseUrl}/analytics`);
    assert.equal(uiRes.status, 200);
    assert.match(uiRes.headers.get("content-type") ?? "", /text\/html/);
    const html = await uiRes.text();
    assert.ok(html.includes(BRAND_COLORS.swiggyOrange));
    assert.ok(html.includes(BRAND_COLORS.charcoal));
    assert.ok(html.includes("/metrics/unit-economics"));
    assert.ok(html.includes("/metrics/sensitivity"));
    assert.ok(html.includes("/pilot/crt"));
    assert.ok(html.includes("/demo/seed-exam-night"));

    // GET / redirects to /analytics
    const rootRes = await fetch(`${started.baseUrl}/`, { redirect: "manual" });
    assert.equal(rootRes.status, 302);
    assert.equal(rootRes.headers.get("location"), "/analytics");

    assert.equal(fetchCalls, 0);
  });

  it("handles live upstream probing and graceful mock-fallback when SWIGGY_MCP_MODE=live", async () => {
    // 1. All upstreams reachable -> dataSource === "live"
    const liveFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/health")) {
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/sites")) {
        return new Response(JSON.stringify({ sites: [{ siteId: "S1" }, { siteId: "S2" }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    };

    const liveStarted = await startTestServer(makeConfig({ mode: "live" }), liveFetch);
    activeServer = liveStarted.server;

    const liveHealth = await readJson<HealthPayload>(await fetch(`${liveStarted.baseUrl}/health`));
    assert.equal(liveHealth.mode, "live");
    assert.equal(liveHealth.dataSource, "live");
    assert.equal(liveHealth.upstream?.allReachable, true);
    assert.equal(liveHealth.upstream?.waveEngineSites.siteCount, 2);

    await closeServer(activeServer);
    activeServer = null;

    // 2. Upstreams unreachable -> degrades to "mock-fallback"
    const failingFetch: typeof fetch = async () => {
      throw new Error("ECONNREFUSED");
    };
    const fallbackStarted = await startTestServer(makeConfig({ mode: "live" }), failingFetch);
    activeServer = fallbackStarted.server;

    const fallbackHealth = await readJson<HealthPayload>(await fetch(`${fallbackStarted.baseUrl}/health`));
    assert.equal(fallbackHealth.mode, "live");
    assert.equal(fallbackHealth.dataSource, "mock-fallback");
    assert.equal(fallbackHealth.upstream?.allReachable, false);

    const fallbackUe = await readJson<UnitEconomicsReport>(
      await fetch(`${fallbackStarted.baseUrl}/metrics/unit-economics`)
    );
    assert.equal(fallbackUe.dataSource, "mock-fallback");
    assert.equal(fallbackUe.channels.length, 5);
  });

  it("handles OPTIONS CORS, HEAD, 404, 405, 400 malformed JSON, and 413 payload limits", async () => {
    const started = await startTestServer(makeConfig());
    activeServer = started.server;

    // OPTIONS preflight
    const optRes = await fetch(`${started.baseUrl}/demo/seed-exam-night`, {
      method: "OPTIONS",
    });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get("access-control-allow-origin"), "*");
    assert.match(optRes.headers.get("allow") ?? "", /POST/);

    // HEAD /health
    const headRes = await fetch(`${started.baseUrl}/health`, { method: "HEAD" });
    assert.equal(headRes.status, 200);
    assert.equal((await headRes.text()).length, 0);

    // 404 unknown route
    const notFoundRes = await fetch(`${started.baseUrl}/does-not-exist`);
    assert.equal(notFoundRes.status, 404);
    const nfJson = await readJson<ErrorPayload>(notFoundRes);
    assert.equal(nfJson.error.code, "ROUTE_NOT_FOUND");

    // 405 wrong method
    const wrongMethodRes = await fetch(`${started.baseUrl}/demo/seed-exam-night`, {
      method: "GET",
    });
    assert.equal(wrongMethodRes.status, 405);
    assert.match(wrongMethodRes.headers.get("allow") ?? "", /POST/);

    // 400 invalid sensitivity query
    const badSensRes = await fetch(`${started.baseUrl}/metrics/sensitivity?batchSize=99`);
    assert.equal(badSensRes.status, 400);
    assert.equal((await readJson<ErrorPayload>(badSensRes)).error.code, "VALIDATION_ERROR");

    // 400 malformed JSON body
    const badBodyRes = await fetch(`${started.baseUrl}/demo/seed-exam-night`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    });
    assert.equal(badBodyRes.status, 400);
    assert.equal((await readJson<ErrorPayload>(badBodyRes)).error.code, "VALIDATION_ERROR");

    // 413 payload too large (> 1 MiB)
    const oversizedBody = JSON.stringify({ pad: "x".repeat(1024 * 1024 + 32) });
    const tooLargeRes = await fetch(`${started.baseUrl}/demo/seed-exam-night`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: oversizedBody,
    });
    assert.equal(tooLargeRes.status, 413);
    assert.equal((await readJson<ErrorPayload>(tooLargeRes)).error.code, "PAYLOAD_TOO_LARGE");
  });
});
