import type { AnalyticsConfig } from "./config.js";
import type {
  LiveUpstreamStatus,
  UpstreamContext,
  UpstreamProbeStatus,
  UpstreamSitesProbeStatus,
} from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatProbeError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return "TIMEOUT";
    }
    return err.message || err.name || "FETCH_ERROR";
  }
  return String(err);
}

async function probeHealthEndpoint(
  url: string,
  timeoutMs: number,
  fetchFn: typeof fetch
): Promise<UpstreamProbeStatus> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    return {
      ok: false,
      status: null,
      error: formatProbeError(err),
    };
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    return {
      ok: false,
      status: response.status,
      error: `HTTP_${response.status}`,
    };
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    return {
      ok: false,
      status: response.status,
      error: "INVALID_JSON",
    };
  }

  if (!isRecord(parsed) || parsed.status !== "ok") {
    return {
      ok: false,
      status: response.status,
      error: "INVALID_SHAPE",
    };
  }

  return {
    ok: true,
    status: response.status,
  };
}

async function probeSitesEndpoint(
  url: string,
  timeoutMs: number,
  fetchFn: typeof fetch
): Promise<UpstreamSitesProbeStatus> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    return {
      ok: false,
      status: null,
      siteCount: null,
      error: formatProbeError(err),
    };
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    return {
      ok: false,
      status: response.status,
      siteCount: null,
      error: `HTTP_${response.status}`,
    };
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    return {
      ok: false,
      status: response.status,
      siteCount: null,
      error: "INVALID_JSON",
    };
  }

  let siteCount: number | null = null;
  if (Array.isArray(parsed)) {
    siteCount = parsed.length;
  } else if (isRecord(parsed) && Array.isArray(parsed.sites)) {
    siteCount = parsed.sites.length;
  }

  if (siteCount === null) {
    return {
      ok: false,
      status: response.status,
      siteCount: null,
      error: "INVALID_SHAPE",
    };
  }

  return {
    ok: true,
    status: response.status,
    siteCount,
  };
}

function settledProbeOrError(
  result: PromiseSettledResult<UpstreamProbeStatus>
): UpstreamProbeStatus {
  if (result.status === "fulfilled") {
    return result.value;
  }
  return {
    ok: false,
    status: null,
    error: formatProbeError(result.reason),
  };
}

function settledSitesProbeOrError(
  result: PromiseSettledResult<UpstreamSitesProbeStatus>
): UpstreamSitesProbeStatus {
  if (result.status === "fulfilled") {
    return result.value;
  }
  return {
    ok: false,
    status: null,
    siteCount: null,
    error: formatProbeError(result.reason),
  };
}

/**
 * Resolves upstream mode & health context:
 * - In `mock` mode: performs zero outbound HTTP calls and returns `{ dataSource: "mock", upstream: null }`.
 * - In `live` mode: probes Wave Engine (/health, /sites) and MCP Orch (/health) in parallel,
 *   returning `dataSource: "live"` if all succeed or degrading gracefully to `"mock-fallback"`.
 */
const PROBE_CACHE_TTL_MS = 10_000;
const probeCache = new Map<string, { expiresAt: number; value: UpstreamContext }>();

export async function resolveUpstreamContext(
  config: AnalyticsConfig,
  fetchFn: typeof fetch = fetch
): Promise<UpstreamContext> {
  if (config.mode === "mock") {
    return {
      dataSource: "mock",
      upstream: null,
    };
  }

  const waveBase = config.waveEngineUrl.replace(/\/+$/, "");
  const mcpBase = config.mcpOrchUrl.replace(/\/+$/, "");
  const cacheKey = `${waveBase}|${mcpBase}|${config.upstreamTimeoutMs}`;
  if (fetchFn === fetch) {
    const cached = probeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  const [waveHealthSettled, waveSitesSettled, mcpHealthSettled] = await Promise.allSettled([
    probeHealthEndpoint(`${waveBase}/health`, config.upstreamTimeoutMs, fetchFn),
    probeSitesEndpoint(`${waveBase}/sites`, config.upstreamTimeoutMs, fetchFn),
    probeHealthEndpoint(`${mcpBase}/health`, config.upstreamTimeoutMs, fetchFn),
  ]);

  const waveEngineHealth = settledProbeOrError(waveHealthSettled);
  const waveEngineSites = settledSitesProbeOrError(waveSitesSettled);
  const mcpOrchHealth = settledProbeOrError(mcpHealthSettled);

  const allReachable =
    waveEngineHealth.ok && waveEngineSites.ok && mcpOrchHealth.ok;

  const upstream: LiveUpstreamStatus = {
    probedAt: new Date().toISOString(),
    allReachable,
    waveEngineHealth,
    waveEngineSites,
    mcpOrchHealth,
  };

  const result: UpstreamContext = {
    dataSource: allReachable ? "live" : "mock-fallback",
    upstream,
  };
  if (fetchFn === fetch) {
    probeCache.set(cacheKey, { expiresAt: Date.now() + PROBE_CACHE_TTL_MS, value: result });
  }
  return result;
}
