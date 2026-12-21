import type { SwiggyMcpMode } from "./contracts";

const MIN_TIMEOUT_MS = 400;
const MAX_TIMEOUT_MS = 15_000;

export function getServerMode(): SwiggyMcpMode {
  const raw = (process.env.SWIGGY_MCP_MODE ?? process.env.NEXT_PUBLIC_SWIGGY_MCP_MODE ?? "mock")
    .trim()
    .toLowerCase();
  return raw === "live" ? "live" : "mock";
}

export function getUpstreamUrls() {
  const rawTimeout = Number(process.env.UPSTREAM_TIMEOUT_MS ?? 1800);
  const timeoutMs = Number.isFinite(rawTimeout)
    ? Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.floor(rawTimeout)))
    : 1800;

  return {
    waveEngineUrl: (process.env.WAVE_ENGINE_URL ?? "http://localhost:4001").replace(/\/+$/, ""),
    mcpOrchUrl: (process.env.MCP_ORCH_URL ?? "http://localhost:4002").replace(/\/+$/, ""),
    timeoutMs,
  };
}

export type UpstreamResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; kind: "http"; status: number; message: string; payload?: unknown }
  | { ok: false; kind: "network"; reason: string };

export async function safeFetchUpstreamJson<T>(
  url: string,
  init?: RequestInit
): Promise<UpstreamResult<T>> {
  const { timeoutMs } = getUpstreamUrls();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
      cache: "no-store",
    });
    const text = await res.text().catch(() => "");
    let parsed: unknown = undefined;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = undefined;
      }
    }
    if (!res.ok) {
      const errMsg =
        (parsed as { error?: { message?: string }; message?: string } | undefined)?.error?.message ??
        (parsed as { message?: string } | undefined)?.message ??
        `Upstream returned HTTP ${res.status}`;
      return { ok: false, kind: "http", status: res.status, message: errMsg, payload: parsed };
    }
    return { ok: true, status: res.status, data: parsed as T };
  } catch (err) {
    return {
      ok: false,
      kind: "network",
      reason: err instanceof Error ? err.message : "unreachable",
    };
  } finally {
    clearTimeout(timer);
  }
}
