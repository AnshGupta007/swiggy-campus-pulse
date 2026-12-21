"use client";

import React from "react";
import { Bike, Clock, ShieldCheck, TrendingDown } from "lucide-react";
import type { GateCongestionMetrics } from "@/lib/types";
import { formatInt, formatPercent, formatDecimal, safeNumber } from "./formatters";

interface GateCongestionPanelProps {
  metrics: GateCongestionMetrics;
  selectedSiteId: string;
}

export function GateCongestionPanel({
  metrics,
  selectedSiteId,
}: GateCongestionPanelProps) {
  const reductionPct = safeNumber(metrics.headlineBikeReductionPercent, 0);
  const soloDaily = safeNumber(metrics.soloBikesDaily, 0);
  const waveDaily = safeNumber(metrics.waveBikesDaily, 0);
  const savedDaily = safeNumber(metrics.bikesSavedDaily, 0);
  const avgDwell = safeNumber(metrics.avgGateDwellMinutes, 0);

  return (
    <section
      aria-labelledby="gate-congestion-heading"
      data-testid="gate-congestion-panel"
      className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-orange-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-orange-ink">
            <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
            Gate Congestion Tracker
          </div>
          <h2
            id="gate-congestion-heading"
            className="mt-2 text-lg font-extrabold tracking-tight text-brand-charcoal sm:text-xl"
          >
            Hostel Gate Bike-Trip Reduction &amp; Live Rack Occupancy
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Consolidating scattered solo drops into 5 daily wave windows cuts security-gate bike traffic across campus gates.
          </p>
        </div>

        {/* Headline ~78% Reduction Pill */}
        <div
          data-testid="gate-reduction-headline"
          className="rounded-2xl bg-brand-charcoal px-4 py-3 text-white shadow-sm"
        >
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Campus Gate Bike Reduction
          </span>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-extrabold tracking-tight text-brand-orange tabular-nums">
              ~{formatPercent(reductionPct)}
            </span>
            <span className="text-xs font-semibold text-emerald-300">
              ({formatInt(savedDaily)} trips saved/day)
            </span>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-brand-orange/35 bg-brand-orange-soft/60 p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-brand-orange-ink">
            <span>Bike Reduction</span>
            <TrendingDown className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums">
            ~{formatPercent(reductionPct)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            {formatInt(waveDaily)} wave bikes vs. {formatInt(soloDaily)} solo/day
          </p>
        </div>

        <div className="rounded-xl border border-line bg-canvas p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Solo vs. Wave Bikes / Day</span>
            <Bike className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums">
            {formatInt(soloDaily)} → {formatInt(waveDaily)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Across 5 scheduled IST wave windows
          </p>
        </div>

        <div className="rounded-xl border border-line bg-canvas p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Total Bikes Saved / Day</span>
            <ShieldCheck className="h-4 w-4 text-status-green" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-status-green tabular-nums">
            {formatInt(savedDaily)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Fewer gate security check-ins daily
          </p>
        </div>

        <div className="rounded-xl border border-line bg-canvas p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Avg Gate Dwell Time</span>
            <Clock className="h-4 w-4 text-brand-charcoal" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums">
            {formatDecimal(avgDwell, 1)} min
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            QR rack-drop clearance at gate
          </p>
        </div>
      </div>

      {/* Site-by-Site Congestion & Live Rack Cubby Occupancy Table */}
      <div className="mt-5">
        {metrics.sites.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-canvas px-4 py-6 text-center text-sm text-slate-600">
            No gate congestion site telemetry available yet.
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="gate-congestion-table-caption"
            className="overflow-x-auto rounded-xl border border-line bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-orange-ink"
          >
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <caption
                id="gate-congestion-table-caption"
                className="border-b border-line bg-canvas/80 px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                Per-Site Gate Congestion &amp; Live Thermal Rack Cubby Occupancy
              </caption>
              <thead>
                <tr className="border-b border-line bg-canvas/50 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th scope="col" className="px-4 py-3">
                    Campus Site
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Gate Rack
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Solo / Window
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Wave / Window
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Bike Reduction
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Live Cubby Occupancy
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {metrics.sites.map((site) => {
                  const isSelected = site.siteId === selectedSiteId;
                  const totalCubbies = Math.max(1, safeNumber(site.cubbyTotalCount, 24));
                  const occupiedCubbies = safeNumber(site.cubbyOccupiedCount, 0);
                  const occupancyPct = Math.min(
                    100,
                    Math.round((occupiedCubbies / totalCubbies) * 100)
                  );

                  return (
                    <tr
                      key={site.siteId}
                      className={
                        isSelected ? "bg-brand-orange-soft/35" : "hover:bg-canvas/50"
                      }
                    >
                      <th
                        scope="row"
                        className="px-4 py-3 font-bold text-brand-charcoal"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{site.siteName}</span>
                          {isSelected ? (
                            <span className="rounded bg-brand-orange px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand-charcoal">
                              ACTIVE SITE
                            </span>
                          ) : null}
                        </div>
                        <span className="mt-0.5 block font-mono text-[11px] font-normal text-slate-500">
                          {site.siteId} · {site.activeWindows} windows/day
                        </span>
                      </th>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-brand-charcoal">
                        {site.gateRackId}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                        {formatInt(site.soloBikesPerWindow)} bikes
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-brand-charcoal tabular-nums">
                        {formatInt(site.waveBikesPerWindow)} bikes
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-flex items-center rounded-full bg-status-green-soft px-2.5 py-0.5 font-mono text-xs font-bold text-status-green tabular-nums">
                          -{formatPercent(site.bikeReductionPercent)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className="font-mono text-xs font-bold text-brand-charcoal tabular-nums">
                            {formatInt(occupiedCubbies)} / {formatInt(site.cubbyTotalCount)} cubbies
                          </span>
                          <div
                            className="h-1.5 w-24 overflow-hidden rounded-full bg-line"
                            aria-hidden="true"
                          >
                            <div
                              className="h-full rounded-full bg-brand-orange"
                              style={{ width: `${occupancyPct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
