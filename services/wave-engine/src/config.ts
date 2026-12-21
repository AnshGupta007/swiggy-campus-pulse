import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SwiggyMcpModeSchema, type SwiggyMcpMode } from "@campus-pulse/contracts";

export type StorePreference = "auto" | "sqlite" | "memory";

export interface WaveEngineConfig {
  mode: SwiggyMcpMode;
  mcpBaseUrl: string;
  port: number;
  host: string;
  store: StorePreference;
  dbPath: string;
  seedDemo: boolean;
  sealSecret: string;
  corsOrigins: string[];
}

/**
 * Lightweight zero-dependency .env loader compatible with Node 20+.
 * Never overrides environment variables that are already explicitly set.
 */
export function loadDotEnv(candidates: string[] = [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]): void {
  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue;
    const raw = readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let value = trimmed.slice(eqIdx + 1).trim();
      if (
        (value.startsWith("\"") && value.endsWith("\"")) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  }
}

export function readWaveEngineConfig(env: NodeJS.ProcessEnv = process.env): WaveEngineConfig {
  const rawMode = (env.SWIGGY_MCP_MODE ?? "mock").toLowerCase();
  const mode = SwiggyMcpModeSchema.parse(rawMode);

  const rawStore = (env.WAVE_ENGINE_STORE ?? "auto").toLowerCase();
  const store: StorePreference =
    rawStore === "sqlite" || rawStore === "memory" ? rawStore : "auto";

  const port = Number.parseInt(env.WAVE_ENGINE_PORT ?? env.PORT ?? "4001", 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid WAVE_ENGINE_PORT: ${env.WAVE_ENGINE_PORT}`);
  }

  const corsOrigins = (env.WAVE_ENGINE_CORS_ORIGINS ?? "http://localhost:3000,http://localhost:3001")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    mode,
    mcpBaseUrl: (env.SWIGGY_MCP_BASE_URL ?? "http://localhost:4002").replace(/\/+$/, ""),
    port,
    host: env.WAVE_ENGINE_HOST ?? "0.0.0.0",
    store,
    dbPath: env.WAVE_ENGINE_DB_PATH ?? "./data/wave-engine.sqlite",
    seedDemo: (env.WAVE_ENGINE_SEED_DEMO ?? "true").toLowerCase() !== "false",
    sealSecret: env.WAVE_ENGINE_SEAL_SECRET ?? "dev-campus-pulse-tamper-seal-secret",
    corsOrigins,
  };
}
