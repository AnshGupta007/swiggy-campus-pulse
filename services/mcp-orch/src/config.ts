import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SwiggyMcpModeSchema, type SwiggyMcpMode } from "@campus-pulse/contracts";

export interface McpOrchConfig {
  port: number;
  host: string;
  mode: SwiggyMcpMode;
  waveEngineUrl: string;
  waveEngineTimeoutMs: number;
  mcpUrls: {
    food: string;
    im: string;
    dineout: string;
    scenes: string;
  };
  mcpTimeoutMs: number;
  oauth: {
    authorizeUrl: string;
    tokenUrl: string;
    clientId: string;
    redirectUri: string;
    scope: string;
    accessToken?: string;
    refreshToken?: string;
  };
  cartLockTtlMs: number;
  corsOrigin: string;
}

/** Minimal .env loader that never clobbers already-set process.env variables. */
export function loadDotEnv(cwd: string = process.cwd()): void {
  const candidates = [resolve(cwd, ".env"), resolve(cwd, "../../.env")];
  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue;
    const raw = readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!key || key in process.env) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}

function parseIntEnv(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): McpOrchConfig {
  const modeResult = SwiggyMcpModeSchema.safeParse((env.SWIGGY_MCP_MODE ?? "mock").toLowerCase());
  const mode: SwiggyMcpMode = modeResult.success ? modeResult.data : "mock";

  return {
    port: parseIntEnv(env.PORT, 4002),
    host: env.HOST ?? "0.0.0.0",
    mode,
    waveEngineUrl: (env.WAVE_ENGINE_URL ?? "http://127.0.0.1:4001").replace(/\/+$/, ""),
    waveEngineTimeoutMs: parseIntEnv(env.WAVE_ENGINE_TIMEOUT_MS, 1200),
    mcpUrls: {
      food: env.SWIGGY_MCP_FOOD_URL ?? "https://mcp.swiggy.com/food",
      im: env.SWIGGY_MCP_IM_URL ?? "https://mcp.swiggy.com/im",
      dineout: env.SWIGGY_MCP_DINEOUT_URL ?? "https://mcp.swiggy.com/dineout",
      scenes: env.SWIGGY_MCP_SCENES_URL ?? "https://mcp.swiggy.com/scenes",
    },
    mcpTimeoutMs: parseIntEnv(env.SWIGGY_MCP_TIMEOUT_MS, 8000),
    oauth: {
      authorizeUrl: env.SWIGGY_OAUTH_AUTHORIZE_URL ?? "https://mcp.swiggy.com/oauth/authorize",
      tokenUrl: env.SWIGGY_OAUTH_TOKEN_URL ?? "https://mcp.swiggy.com/oauth/token",
      clientId: env.SWIGGY_OAUTH_CLIENT_ID ?? "campus-pulse-mcp-orch",
      redirectUri: env.SWIGGY_OAUTH_REDIRECT_URI ?? "http://localhost:4002/auth/pkce/callback",
      scope: env.SWIGGY_OAUTH_SCOPE ?? "mcp:food mcp:im mcp:dineout mcp:scenes",
      accessToken: env.SWIGGY_OAUTH_ACCESS_TOKEN || undefined,
      refreshToken: env.SWIGGY_OAUTH_REFRESH_TOKEN || undefined,
    },
    cartLockTtlMs: parseIntEnv(env.CART_LOCK_TTL_MS, 15 * 60 * 1000),
    corsOrigin: env.CORS_ORIGIN ?? "*",
  };
}
