"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Radio, RefreshCw, ShieldAlert } from "lucide-react";
import { useOps } from "./OpsProvider";

function formatSyncTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(parsed);
  } catch {
    return iso.slice(11, 19) || iso;
  }
}

export function ConnectionBanner() {
  const { data, loading, error, refreshBootstrap, selectedSiteId } = useOps();

  if (error) {
    return (
      <div
        role="alert"
        className="mb-4 flex flex-col gap-3 rounded-xl border border-status-red/30 bg-status-red-soft px-4 py-3 text-status-red sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-bold">Ops BFF Sync Error</p>
            <p className="text-xs text-status-red/90">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshBootstrap(selectedSiteId)}
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-status-red px-3.5 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Retry Sync
        </button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  if (data.connectionStatus === "DEGRADED_FALLBACK") {
    return (
      <div
        role="alert"
        data-testid="connection-banner-degraded"
        className="mb-4 flex flex-col gap-3 rounded-xl border border-status-amber/40 bg-status-amber-soft px-4 py-3 text-brand-charcoal shadow-sm sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-status-amber"
            aria-hidden="true"
          />
          <div className="space-y-0.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-status-amber px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide text-white">
                DEGRADED_FALLBACK
              </span>
              <span className="font-bold text-brand-charcoal">
                Port 4001 unreachable — continuing on hydrated local ops store
              </span>
            </div>
            <p className="text-xs text-brand-charcoal/80">
              Reason:{" "}
              <span className="font-mono font-medium">
                {data.fallbackReason ?? "Upstream wave-engine request timed out"}
              </span>
              {data.lastErrorAt ? (
                <span className="ml-2 font-mono text-[11px] text-brand-charcoal/65 tabular-nums">
                  (at {formatSyncTime(data.lastErrorAt)} IST)
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refreshBootstrap(selectedSiteId)}
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand-charcoal px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-charcoal-soft disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-brand-orange ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Retry Port 4001
        </button>
      </div>
    );
  }

  if (data.connectionStatus === "LIVE_WAVE_ENGINE") {
    return (
      <div
        data-testid="connection-banner-live"
        className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-status-green/25 bg-status-green-soft px-3.5 py-2 text-xs text-status-green"
      >
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-semibold">
            Synced with Wave Engine ({data.waveEngineUrl})
          </span>
          <span className="hidden rounded bg-white/70 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-status-green sm:inline">
            SWIGGY_MCP_MODE={data.mcpMode}
          </span>
        </div>
        <span className="font-mono text-[11px] tabular-nums">
          Last sync: {formatSyncTime(data.lastSyncedAt)} IST
        </span>
      </div>
    );
  }

  return (
    <div
      data-testid="connection-banner-standalone"
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs text-slate-600 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Radio className="h-4 w-4 shrink-0 text-brand-orange-ink" aria-hidden="true" />
        <span className="font-semibold text-brand-charcoal">
          Standalone Deterministic Ops Mode
        </span>
        <span className="text-slate-500">
          Using <code className="text-[11px] font-semibold">@campus-pulse/contracts</code>{" "}
          fixtures
          {data.standaloneOnly
            ? " (OPS_STANDALONE_ONLY=true)"
            : ` — auto-connects to ${data.waveEngineUrl} when online`}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
          Synced {formatSyncTime(data.lastSyncedAt)} IST
        </span>
        {!data.standaloneOnly ? (
          <button
            type="button"
            onClick={() => void refreshBootstrap(selectedSiteId)}
            disabled={loading}
            className="font-semibold text-brand-orange-ink underline-offset-2 hover:underline disabled:opacity-60"
          >
            Probe Port 4001
          </button>
        ) : null}
      </div>
    </div>
  );
}
