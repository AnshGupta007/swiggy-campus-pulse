import type { SwiggyMcpMode } from "@campus-pulse/contracts";

export interface OpsRuntimeEnv {
  mcpMode: SwiggyMcpMode;
  waveEngineUrl: string;
  upstreamTimeoutMs: number;
  opsStandaloneOnly: boolean;
  opsPublicBaseUrl: string;
}

export function getOpsEnv(): OpsRuntimeEnv {
  const rawMode = (
    process.env.SWIGGY_MCP_MODE ??
    process.env.NEXT_PUBLIC_SWIGGY_MCP_MODE ??
    "mock"
  )
    .trim()
    .toLowerCase();
  const mcpMode: SwiggyMcpMode = rawMode === "live" ? "live" : "mock";

  const rawWaveUrl =
    process.env.WAVE_ENGINE_URL ??
    process.env.NEXT_PUBLIC_WAVE_ENGINE_URL ??
    "http://localhost:4001";
  const waveEngineUrl = rawWaveUrl.replace(/\/+$/, "");

  const parsedTimeout = Number(process.env.UPSTREAM_TIMEOUT_MS ?? 1800);
  const upstreamTimeoutMs =
    Number.isFinite(parsedTimeout) && parsedTimeout >= 200 ? Math.round(parsedTimeout) : 1800;

  const opsStandaloneOnly =
    (process.env.OPS_STANDALONE_ONLY ?? "false").trim().toLowerCase() === "true";

  const opsPublicBaseUrl = (process.env.OPS_PUBLIC_BASE_URL ?? "http://localhost:3001").replace(
    /\/+$/,
    ""
  );

  return {
    mcpMode,
    waveEngineUrl,
    upstreamTimeoutMs,
    opsStandaloneOnly,
    opsPublicBaseUrl,
  };
}

export function getDefaultDropProofUrl(): string {
  return `${getOpsEnv().opsPublicBaseUrl}/images/seal-proof-4b.jpg`;
}
