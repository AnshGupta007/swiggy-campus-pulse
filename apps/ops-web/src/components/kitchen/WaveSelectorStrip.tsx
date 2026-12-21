"use client";

import React from "react";
import { Clock, Layers, MapPin } from "lucide-react";
import type { CampusSite, WaveStatus } from "@campus-pulse/contracts";
import type { OpsWaveDetail } from "@/lib/types";

interface WaveSelectorStripProps {
  sites: CampusSite[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  siteWaves: OpsWaveDetail[];
  activeWaveId: string | null;
  onSelectWave: (waveId: string) => void;
}

function getStatusBadge(status: WaveStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "LOCKED":
      return {
        label: "Preparing (LOCKED)",
        className:
          "border-brand-orange/35 bg-brand-orange-soft text-brand-orange-ink",
      };
    case "DISPATCHED":
      return {
        label: "Dispatched",
        className: "border-sky-300 bg-sky-50 text-sky-900",
      };
    case "RACK_DROPPED":
      return {
        label: "Dropped in Rack",
        className: "border-status-green/35 bg-status-green-soft text-status-green",
      };
    case "OPEN":
      return {
        label: "Open Window",
        className: "border-status-amber/35 bg-status-amber-soft text-status-amber",
      };
    case "FALLBACK_ECO":
      return {
        label: "Fallback Eco",
        className: "border-slate-300 bg-slate-100 text-slate-700",
      };
  }
}

export function WaveSelectorStrip({
  sites,
  selectedSiteId,
  onSelectSite,
  siteWaves,
  activeWaveId,
  onSelectWave,
}: WaveSelectorStripProps) {
  return (
    <section
      aria-label="Campus site and wave selector"
      className="rounded-2xl border border-line bg-surface p-4 shadow-card"
    >
      <div className="flex flex-col gap-3 border-b border-line pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          <h2 className="text-sm font-bold text-brand-charcoal">
            Active Site Waves
          </h2>
          <span className="rounded-md bg-canvas px-2 py-0.5 font-mono text-xs font-semibold text-slate-600 tabular-nums">
            {siteWaves.length} {siteWaves.length === 1 ? "wave" : "waves"}
          </span>
        </div>

        {/* Quick Campus Site Switcher Pills */}
        <div
          role="group"
          aria-label="Quick campus site switcher"
          className="flex flex-wrap items-center gap-1.5"
        >
          {sites.map((site) => {
            const isSelected = site.siteId === selectedSiteId;
            return (
              <button
                key={site.siteId}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectSite(site.siteId)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  isSelected
                    ? "border-brand-charcoal bg-brand-charcoal text-white shadow-sm"
                    : "border-line bg-canvas text-slate-700 hover:border-brand-orange-ink/50 hover:bg-brand-orange-soft/50"
                }`}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{site.siteId.replace("SITE-", "")}</span>
                <span className="font-mono text-[11px] opacity-80">
                  ({site.gateRackId})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {siteWaves.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">
          No waves are currently scheduled for this campus site.
        </p>
      ) : (
        <div
          role="tablist"
          aria-label="Waves for selected site"
          className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3"
        >
          {siteWaves.map((item) => {
            const isActive = item.wave.waveId === activeWaveId;
            const badge = getStatusBadge(item.wave.status);
            const orderCount = item.orders.length;
            return (
              <button
                key={item.wave.waveId}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectWave(item.wave.waveId)}
                className={`flex w-full flex-col justify-between gap-2 rounded-xl border p-3 text-left transition ${
                  isActive
                    ? "border-brand-orange bg-brand-orange-soft/60 shadow-sm ring-1 ring-brand-orange"
                    : "border-line bg-canvas/60 hover:border-brand-orange/60 hover:bg-surface"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-brand-charcoal tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-brand-orange-ink" aria-hidden="true" />
                    {item.wave.windowTime} IST
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>

                <div className="flex w-full items-center justify-between gap-2 text-xs">
                  <span className="truncate font-mono font-semibold text-slate-700">
                    {item.wave.waveId}
                  </span>
                  <span className="shrink-0 font-mono font-bold text-brand-charcoal tabular-nums">
                    {orderCount} {orderCount === 1 ? "order" : "orders"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
