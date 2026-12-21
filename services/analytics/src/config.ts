import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SwiggyMcpModeSchema, type SwiggyMcpMode } from "@campus-pulse/contracts";

export interface AnalyticsConfig {
  port: number;
  host: string;
  mode: SwiggyMcpMode;
  waveEngineUrl: string;
  mcpOrchUrl: string;
  upstreamTimeoutMs: number;
  corsOrigin: string;
}

/**
 * Lightweight zero-dependency .env loader compatible with Node 20+.
 * Checks service-local .env then monorepo root .env and never overwrites
 * already-set environment variables.
 */
export function loadDotEnv(
  cwd: string = process.cwd(),
  targetEnv: NodeJS.ProcessEnv = process.env
): void {
  const candidates = [resolve(cwd, ".env"), resolve(cwd, "../../.env")];
  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue;
    const raw = readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!key || key in targetEnv) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      targetEnv[key] = val;
    }
  }
}

function parsePort(env: NodeJS.ProcessEnv): number {
  const analyticsPort = env.ANALYTICS_PORT?.trim();
  const genericPort = env.PORT?.trim();
  const rawPort = analyticsPort || genericPort;
  const sourceKey = analyticsPort ? "ANALYTICS_PORT" : "PORT";

  if (!rawPort) {
    return 4003;
  }

  if (!/^\d+$/.test(rawPort)) {
    throw new Error(`Invalid ${sourceKey} "${rawPort}": expected an integer between 1 and 65535.`);
  }

  const parsed = Number.parseInt(rawPort, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid ${sourceKey} "${rawPort}": port must be between 1 and 65535.`);
  }

  return parsed;
}

function parsePositiveInt(
  raw: string | undefined,
  name: string,
  fallback: number,
  max = 60_000
): number {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return fallback;
  }
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid ${name} "${trimmed}": expected a positive integer.`);
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > max) {
    throw new Error(`Invalid ${name} "${trimmed}": expected an integer between 1 and ${max}.`);
  }
  return parsed;
}

function parseMode(raw: string | undefined): SwiggyMcpMode {
  const trimmed = raw?.trim().toLowerCase();
  if (!trimmed) {
    return "mock";
  }
  const parsed = SwiggyMcpModeSchema.safeParse(trimmed);
  if (!parsed.success) {
    throw new Error(
      `Invalid SWIGGY_MCP_MODE "${raw}": expected "mock" or "live".`
    );
  }
  return parsed.data;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AnalyticsConfig {
  const port = parsePort(env);
  const mode = parseMode(env.SWIGGY_MCP_MODE);
  const upstreamTimeoutMs = parsePositiveInt(
    env.UPSTREAM_TIMEOUT_MS,
    "UPSTREAM_TIMEOUT_MS",
    1200
  );

  const waveEngineUrl = (env.WAVE_ENGINE_URL?.trim() || "http://127.0.0.1:4001").replace(
    /\/+$/,
    ""
  );
  const mcpOrchUrl = (
    env.MCP_ORCH_URL?.trim() ||
    env.SWIGGY_MCP_BASE_URL?.trim() ||
    "http://127.0.0.1:4002"
  ).replace(/\/+$/, "");

  return {
    port,
    host: env.HOST?.trim() || "0.0.0.0",
    mode,
    waveEngineUrl,
    mcpOrchUrl,
    upstreamTimeoutMs,
    corsOrigin: env.CORS_ORIGIN?.trim() || "*",
  };
}
