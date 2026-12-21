import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http, { type Server } from "node:http";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { BASELINE_CRT_SITES } from "../src/fixtures/crt-sites.js";
import { evaluateCrtPilot } from "../src/services/crt-engine.js";
import { createAnalyticsServer } from "../src/server.js";
import { loadConfig } from "../src/config.js";
import { renderAnalyticsDashboardHtml } from "../src/ui/analytics-html.js";
import type { CrtSiteMetric } from "../src/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SERVICE_DIR = resolve(__dirname, "..", "..");

function cloneBaselineSites(): CrtSiteMetric[] {
  return BASELINE_CRT_SITES.map((s) => ({ ...s }));
}

async function listenEphemeral(server: Server): Promise<number> {
  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  return addr.port;
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolveClose, rejectClose) => {
    server.close((err) => (err ? rejectClose(err) : resolveClose()));
  });
}

describe("Gate 2 Challenger Regression Probes", () => {
  it("renders /analytics HTML with syntactically valid client JS and matching DOM element IDs", () => {
    const html = renderAnalyticsDashboardHtml();
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    const scriptBody = scriptMatch?.[1];
    assert.ok(scriptBody, "Expected inline <script> in /analytics HTML");

    // Verify client JS parses cleanly without SyntaxError
    assert.doesNotThrow(() => new vm.Script(scriptBody));

    // Verify every getElementById("...") in client JS corresponds to an id="..." in HTML
    const idsInHtml = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    const idsInScript = [
      ...new Set([...scriptBody.matchAll(/getElementById\("([^"]+)"\)/g)].map((m) => m[1])),
    ];
    assert.ok(idsInScript.length > 0);
    for (const id of idsInScript) {
      assert.equal(idsInHtml.has(id), true, `Client JS references missing DOM id "${id}"`);
    }
  });

  it("enforces exact boundary thresholds on CRT Stage-Gates and handles icc=0.999", () => {
    // Shrinkage at exact 1.2% MUST FAIL (strict < 1.2%)
    const exactShrinkageFail = cloneBaselineSites().map((s) =>
      s.arm === "TREATMENT" ? { ...s, shrinkagePct: 1.2 } : s
    );
    const shrinkReport = evaluateCrtPilot(exactShrinkageFail);
    const shrinkGate = shrinkReport.stageGates.find((g) => g.gateId === "SHRINKAGE");
    assert.ok(shrinkGate);
    assert.equal(shrinkGate.passed, false);
    assert.equal(shrinkReport.allGatesPassed, false);

    // Exact floor values for Batch (3.8), Rider Pay (25), and Food CM (7.5) MUST PASS
    const exactFloors = cloneBaselineSites().map((s) =>
      s.arm === "TREATMENT"
        ? { ...s, avgBatchSize: 3.8, riderPayLiftPct: 25, foodCmPct: 7.5 }
        : s
    );
    const floorReport = evaluateCrtPilot(exactFloors);
    assert.equal(floorReport.allGatesPassed, true);

    // Near-unity ICC (0.999) remains valid and finite
    const nearUnityIcc = evaluateCrtPilot(cloneBaselineSites(), { icc: 0.999 });
    assert.equal(Number.isFinite(nearUnityIcc.power.statisticalPowerPct), true);
    assert.equal(nearUnityIcc.power.meets80PctPower, false);
  });

  it("enforces chunked 413 >1MiB, exact 1MiB 200, trailing slashes, duplicate query 400, and GET / 302", async () => {
    const server = createAnalyticsServer(loadConfig({ SWIGGY_MCP_MODE: "mock" }));
    const port = await listenEphemeral(server);
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // Chunked transfer-encoding without Content-Length exceeding 1 MiB -> 413
      const chunkedStatus = await new Promise<number>((resolveStatus) => {
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port,
            path: "/demo/seed-exam-night",
            method: "POST",
            headers: {
              "content-type": "application/json",
              "transfer-encoding": "chunked",
            },
          },
          (res) => {
            res.resume();
            res.on("end", () => resolveStatus(res.statusCode ?? 0));
          }
        );
        req.write('{"pad":"');
        req.write("x".repeat(1024 * 1024 + 1));
        req.write('"}');
        req.end();
      });
      assert.equal(chunkedStatus, 413);

      // Exact 1 MiB valid JSON object -> 200
      const prefix = '{"pad":"';
      const suffix = '"}';
      const exactBody =
        prefix + "x".repeat(1024 * 1024 - prefix.length - suffix.length) + suffix;
      assert.equal(Buffer.byteLength(exactBody, "utf8"), 1024 * 1024);
      const exactRes = await fetch(`${baseUrl}/demo/seed-exam-night`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: exactBody,
      });
      assert.equal(exactRes.status, 200);

      // Non-object JSON array -> 400
      const arrRes = await fetch(`${baseUrl}/demo/seed-exam-night`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "[1,2,3]",
      });
      assert.equal(arrRes.status, 400);

      // Trailing slashes & GET / redirect
      assert.equal((await fetch(`${baseUrl}/health/`)).status, 200);
      assert.equal((await fetch(`${baseUrl}/pilot/crt/`)).status, 200);
      const rootRes = await fetch(`${baseUrl}/`, { redirect: "manual" });
      assert.equal(rootRes.status, 302);
      assert.equal(rootRes.headers.get("location"), "/analytics");

      // Duplicate query params -> 400
      assert.equal(
        (await fetch(`${baseUrl}/metrics/sensitivity?aovInr=211&aovInr=220`)).status,
        400
      );
      assert.equal((await fetch(`${baseUrl}/pilot/crt?icc=0.02&icc=0.05`)).status, 400);
    } finally {
      await closeServer(server);
    }
  });

  it("spawns dist/server.js in live mode against real TCP upstreams with bounded parallel timeout", async () => {
    const waveServer = http.createServer((req, res) => {
      if (req.url === "/health") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ status: "ok" }));
        return;
      }
      if (req.url === "/sites") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ sites: [{ siteId: "SITE-1" }, { siteId: "SITE-2" }] }));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const slowMcpServer = http.createServer((_req, res) => {
      setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ status: "ok" }));
        }
      }, 1500);
    });

    const wavePort = await listenEphemeral(waveServer);
    const mcpPort = await listenEphemeral(slowMcpServer);
    const analyticsPort = 14093;

    const child = spawn("node", ["dist/server.js"], {
      cwd: SERVICE_DIR,
      env: {
        ...process.env,
        ANALYTICS_PORT: String(analyticsPort),
        HOST: "127.0.0.1",
        SWIGGY_MCP_MODE: "live",
        WAVE_ENGINE_URL: `http://127.0.0.1:${wavePort}`,
        MCP_ORCH_URL: `http://127.0.0.1:${mcpPort}`,
        UPSTREAM_TIMEOUT_MS: "250",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    const baseUrl = `http://127.0.0.1:${analyticsPort}`;
    try {
      let ready = false;
      for (let i = 0; i < 40; i++) {
        try {
          const r = await fetch(`${baseUrl}/health`);
          if (r.ok) {
            ready = true;
            const body = (await r.json()) as {
              mode: string;
              dataSource: string;
              upstream: {
                allReachable: boolean;
                waveEngineHealth: { ok: boolean };
                waveEngineSites: { ok: boolean; siteCount: number | null };
                mcpOrchHealth: { ok: boolean; error?: string };
              };
            };
            assert.equal(body.mode, "live");
            assert.equal(body.dataSource, "mock-fallback");
            assert.equal(body.upstream.allReachable, false);
            assert.equal(body.upstream.waveEngineHealth.ok, true);
            assert.equal(body.upstream.waveEngineSites.ok, true);
            assert.equal(body.upstream.waveEngineSites.siteCount, 2);
            assert.equal(body.upstream.mcpOrchHealth.ok, false);
            assert.equal(body.upstream.mcpOrchHealth.error, "TIMEOUT");
            break;
          }
        } catch {
          await new Promise((r) => setTimeout(r, 100));
        }
      }
      assert.equal(ready, true, "Spawned live-mode analytics server failed to become ready");
    } finally {
      child.kill("SIGTERM");
      await new Promise<void>((resolveExit) => {
        child.once("exit", () => resolveExit());
        setTimeout(resolveExit, 1000);
      });
      await closeServer(waveServer);
      await closeServer(slowMcpServer);
    }
  });
});
