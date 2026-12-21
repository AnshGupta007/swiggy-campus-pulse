import {
  CAMPUS_SITES,
  MOCK_MESS_SKIP_CREDITS,
  MOCK_WAVE_ORDERS,
  type CampusSite,
  type MessSkipCredit,
  type WaveOrder,
} from "@campus-pulse/contracts";

export type WaveBridgeSource = "live" | "mock-fallback";

export interface AvailableMessCreditRecord {
  creditId: string;
  studentId: string;
  hostelId: string;
  mealSlot: string;
  skippedAt: string;
  messSavedInr: 65;
  contractorGainInr: 35;
  studentCreditInr: 45;
  status: "CREDITED" | "REDEEMED";
  source: WaveBridgeSource;
}

export interface WaveResolutionResult {
  site: CampusSite;
  wave: WaveOrder;
  source: WaveBridgeSource;
}

/**
 * Bridge client to Phase 1 (wave-engine on Port 4001).
 * Automatically falls back to @campus-pulse/contracts deterministic fixtures when offline.
 */
export class WaveEngineClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly localCreditState: Map<string, AvailableMessCreditRecord>;

  constructor(baseUrl: string, timeoutMs = 1200) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
    this.localCreditState = new Map(
      MOCK_MESS_SKIP_CREDITS.map((credit, idx) => {
        const creditId = `CRED-MOCK-${idx + 1}`;
        return [
          creditId,
          {
            creditId,
            ...credit,
            source: "mock-fallback" as const,
          },
        ];
      })
    );
  }

  private async fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(init?.headers ?? {}),
      },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`WaveEngine ${path} returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  async isReachable(): Promise<boolean> {
    try {
      await this.fetchJson("/health");
      return true;
    } catch {
      return false;
    }
  }

  async listSites(): Promise<{ sites: CampusSite[]; source: WaveBridgeSource }> {
    try {
      const data = await this.fetchJson<{ sites: CampusSite[] }>("/sites");
      if (Array.isArray(data.sites) && data.sites.length > 0) {
        return { sites: data.sites, source: "live" };
      }
    } catch {
      // Offline fallback to frozen contracts fixture.
    }
    return { sites: CAMPUS_SITES, source: "mock-fallback" };
  }

  async resolveWaveForSiteAndWindow(
    siteQuery: string,
    windowTime: string
  ): Promise<WaveResolutionResult> {
    const { sites, source: sitesSource } = await this.listSites();
    const q = siteQuery.toLowerCase();
    const site =
      sites.find((s) => s.siteId.toLowerCase() === q) ??
      sites.find((s) => s.name.toLowerCase().includes(q)) ??
      sites.find((s) => q.includes("block b") && s.siteId === "SITE-HOSTEL-B") ??
      sites.find((s) => q.includes("block a") && s.siteId === "SITE-HOSTEL-A") ??
      sites.find((s) => q.includes("pg") && s.siteId === "SITE-PG-NORTH") ??
      sites[0] ??
      CAMPUS_SITES[0]!;

    if (sitesSource === "live") {
      try {
        const active = await this.fetchJson<{ waves?: WaveOrder[] }>(
          `/waves/${encodeURIComponent(site.siteId)}/active`
        );
        const match =
          active.waves?.find((w) => w.windowTime === windowTime && w.status === "OPEN") ??
          active.waves?.find((w) => w.status === "OPEN") ??
          active.waves?.[0];
        if (match) {
          return { site, wave: match, source: "live" };
        }
      } catch {
        // Fall through to deterministic mock wave below.
      }
    }

    const mockWave =
      MOCK_WAVE_ORDERS.find((w) => w.siteId === site.siteId && w.windowTime === windowTime) ??
      MOCK_WAVE_ORDERS.find((w) => w.siteId === site.siteId) ??
      MOCK_WAVE_ORDERS[0]!;

    return {
      site,
      wave: {
        ...mockWave,
        siteId: site.siteId,
        windowTime: windowTime || mockWave.windowTime,
        waveId:
          mockWave.windowTime === windowTime && mockWave.siteId === site.siteId
            ? mockWave.waveId
            : `WAVE-${site.siteId.replace(/^SITE-/, "")}-${(windowTime || mockWave.windowTime).replace(":", "")}`,
      },
      source: "mock-fallback",
    };
  }

  async getAvailableMessCredits(studentIds: string[]): Promise<AvailableMessCreditRecord[]> {
    const collected: AvailableMessCreditRecord[] = [];
    for (const studentId of studentIds) {
      let loadedLive = false;
      try {
        const live = await this.fetchJson<{
          credits?: Array<
            MessSkipCredit & { creditId?: string; effectiveStatus?: string }
          >;
          entries?: Array<
            MessSkipCredit & { creditId?: string; effectiveStatus?: string }
          >;
        }>(`/mess/credits/${encodeURIComponent(studentId)}`);
        const items = Array.isArray(live.credits) ? live.credits : live.entries;
        if (Array.isArray(items)) {
          loadedLive = true;
          for (const entry of items) {
            if (entry.status === "CREDITED" && entry.effectiveStatus !== "EXPIRED" && entry.creditId) {
              collected.push({
                creditId: entry.creditId,
                studentId: entry.studentId,
                hostelId: entry.hostelId,
                mealSlot: entry.mealSlot,
                skippedAt: entry.skippedAt,
                messSavedInr: entry.messSavedInr,
                contractorGainInr: entry.contractorGainInr,
                studentCreditInr: entry.studentCreditInr,
                status: "CREDITED",
                source: "live",
              });
            }
          }
        }
      } catch {
        // Offline fallback below.
      }

      if (!loadedLive) {
        for (const rec of this.localCreditState.values()) {
          if (rec.studentId === studentId && rec.status === "CREDITED") {
            collected.push({ ...rec });
          }
        }
      }
    }
    return collected;
  }

  async redeemMessCredit(creditId: string, context?: { waveId?: string; orderId?: string }): Promise<boolean> {
    const local = this.localCreditState.get(creditId);
    if (local) {
      if (local.status === "REDEEMED") return true;
      local.status = "REDEEMED";
      return true;
    }
    try {
      await this.fetchJson(`/mess/credits/${encodeURIComponent(creditId)}/redeem`, {
        method: "POST",
        body: JSON.stringify(context ?? {}),
      });
      return true;
    } catch {
      return false;
    }
  }

  listAllMockCredits(): AvailableMessCreditRecord[] {
    return Array.from(this.localCreditState.values()).map((c) => ({ ...c }));
  }
}
