import type {
  CampusSite,
  HealthResponse,
  InstamartSku,
  JoinWaveRequest,
  KitchenClusterSummary,
  MessSkipLedgerEntry,
  RackAssignRequest,
  RackCubbyRecord,
  WaveEvent,
  WaveOrder,
  WaveParticipantOrder,
  WavePartnerRestaurant,
} from "@campus-pulse/contracts";
import { getOpsEnv } from "./env";
import type { RackCapacitySummary } from "./types";

export interface UpstreamActiveWaveSummary extends WaveOrder {
  windowDate: string;
  closeTimeIso: string;
  secondsToClose: number;
  secondsToNudge: number;
  nudgeRequired: boolean;
  neededForUnlock: number;
  batchMultiplier: number;
  fallbackReason: string | null;
  clusterDistanceKm: number | null;
}

export interface UpstreamActiveWavesResponse {
  site: CampusSite;
  rackAvailability: RackCapacitySummary;
  evaluatedAt: string;
  activeWaves: UpstreamActiveWaveSummary[];
}

export interface UpstreamWaveDetailResponse {
  wave: WaveOrder;
  metadata: {
    windowDate: string;
    closeTimeIso: string;
    createdAt: string;
    updatedAt: string;
    lockedAt: string | null;
    dispatchedAt: string | null;
    riderId: string | null;
    fallbackReason: string | null;
    clusterDistanceKm: number | null;
  };
  orders: WaveParticipantOrder[];
  events: WaveEvent[];
  clusterAnalysis: {
    winningCluster: KitchenClusterSummary | null;
    candidateClusters: KitchenClusterSummary[];
  };
}

export interface UpstreamRackResponse {
  rackId: string;
  site: CampusSite;
  capacity: RackCapacitySummary;
  pickupWindowMinutes: number;
  cubbies: RackCubbyRecord[];
}

export interface UpstreamCatalogResponse {
  restaurants: WavePartnerRestaurant[];
  instamartNightDropSkus: InstamartSku[];
}

export interface UpstreamMessCreditsResponse {
  studentId: string;
  monthKey: string;
  availableBalanceInr: number;
  redeemedBalanceInr: number;
  expiredBalanceInr: number;
  skipsUsedThisMonth: number;
  skipsRemainingThisMonth: number;
  credits: MessSkipLedgerEntry[];
}

export type UpstreamResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      kind: "UNREACHABLE" | "SERVER_ERROR" | "DOMAIN_ERROR";
      statusCode: number;
      code: string;
      message: string;
      details?: unknown;
    };

async function requestJson<T>(
  path: string,
  init?: RequestInit
): Promise<UpstreamResult<T>> {
  const { waveEngineUrl, upstreamTimeoutMs } = getOpsEnv();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), upstreamTimeoutMs);

  try {
    const response = await fetch(`${waveEngineUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
      cache: "no-store",
    });

    let body: unknown = null;
    const text = await response.text();
    if (text.length > 0) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    }

    if (!response.ok) {
      const errObj =
        body &&
        typeof body === "object" &&
        "error" in body &&
        body.error &&
        typeof body.error === "object"
          ? (body.error as { code?: string; message?: string; details?: unknown })
          : null;

      const code = errObj?.code ?? `HTTP_${response.status}`;
      const message = errObj?.message ?? `Wave engine returned HTTP ${response.status}`;
      const kind = response.status >= 500 ? "SERVER_ERROR" : "DOMAIN_ERROR";
      return {
        ok: false,
        kind,
        statusCode: response.status,
        code,
        message,
        details: errObj?.details,
      };
    }

    return { ok: true, data: body as T };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === "AbortError"
          ? `Upstream request timed out after ${upstreamTimeoutMs}ms`
          : err.message
        : "Upstream unreachable";
    return {
      ok: false,
      kind: "UNREACHABLE",
      statusCode: 503,
      code: "UPSTREAM_UNREACHABLE",
      message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export const waveClient = {
  checkHealth() {
    return requestJson<HealthResponse>("/health");
  },
  getSites() {
    return requestJson<{ sites: CampusSite[] }>("/sites");
  },
  getCatalog() {
    return requestJson<UpstreamCatalogResponse>("/catalog");
  },
  getActiveWaves(siteId: string, includeFallback = true) {
    const q = includeFallback ? "?includeFallback=true" : "";
    return requestJson<UpstreamActiveWavesResponse>(
      `/waves/${encodeURIComponent(siteId)}/active${q}`
    );
  },
  getWaveDetail(waveId: string) {
    return requestJson<UpstreamWaveDetailResponse>(
      `/waves/${encodeURIComponent(waveId)}`
    );
  },
  joinWave(input: JoinWaveRequest) {
    return requestJson<{
      createdWave: boolean;
      wave: WaveOrder;
      order: WaveParticipantOrder;
    }>("/waves/join", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  evaluateWave(waveId: string) {
    return requestJson<{
      waveId: string;
      alreadyEvaluated: boolean;
      transitioned: boolean;
      action: string;
      wave: WaveOrder;
    }>(`/waves/${encodeURIComponent(waveId)}/evaluate`, {
      method: "POST",
      body: JSON.stringify({ minutesRemaining: 0, autoAssignCubbies: true }),
    });
  },
  dispatchWave(waveId: string, riderId?: string) {
    return requestJson<{
      wave: WaveOrder;
      riderId: string;
      dispatchedAt: string;
    }>(`/waves/${encodeURIComponent(waveId)}/dispatch`, {
      method: "POST",
      body: JSON.stringify({ riderId: riderId ?? "RIDER-CAMPUS-01" }),
    });
  },
  getRack(rackId: string) {
    return requestJson<UpstreamRackResponse>(
      `/racks/${encodeURIComponent(rackId)}`
    );
  },
  assignRack(rackId: string, input: RackAssignRequest) {
    return requestJson<{
      rackId: string;
      waveId: string | null;
      assigned: RackCubbyRecord[];
      cubbyAssignments: Record<string, string>;
      waveStatus: string | null;
    }>(`/racks/${encodeURIComponent(rackId)}/assign`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  getStudentMessCredits(studentId: string) {
    return requestJson<UpstreamMessCreditsResponse>(
      `/mess/credits/${encodeURIComponent(studentId)}`
    );
  },
};
