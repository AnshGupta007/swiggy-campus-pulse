"use client";

import React from "react";
import { Award, Clock, PackageCheck, Route, TrendingUp, Zap } from "lucide-react";
import type { RiderEarningsComparison } from "@/lib/types";

export interface RiderEarningsCardProps {
  earnings: RiderEarningsComparison;
}

export function RiderEarningsCard({ earnings }: RiderEarningsCardProps) {
  const { campusPulse, soloBaseline, completedDropsToday, activeSessionBonusInr } =
    earnings;

  const maxHourly = Math.max(campusPulse.netHourlyInr, soloBaseline.netHourlyInr, 1);
  const pulseHourlyPct = Math.round((campusPulse.netHourlyInr / maxHourly) * 100);
  const soloHourlyPct = Math.round((soloBaseline.netHourlyInr / maxHourly) * 100);

  const maxWait = Math.max(
    campusPulse.waitMinutesPerOrder,
    soloBaseline.waitMinutesPerOrder,
    1
  );
  const pulseWaitPct = Math.max(
    8,
    Math.round((campusPulse.waitMinutesPerOrder / maxWait) * 100)
  );
  const soloWaitPct = Math.round((soloBaseline.waitMinutesPerOrder / maxWait) * 100);

  return (
    <section
      aria-labelledby="rider-earnings-heading"
      className="on-dark overflow-hidden rounded-2xl border border-white/10 bg-brand-charcoal text-white shadow-card"
    >
      {/* Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange text-brand-charcoal shadow-sm">
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="rider-earnings-heading"
                className="text-base font-extrabold tracking-tight text-white"
              >
                Live Rider Earnings Comparison
              </h2>
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300 tabular-nums">
                +{campusPulse.upliftPercent.toFixed(1)}% Net Pay
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Single-corridor (&lt;{earnings.corridorMaxDistanceKm} km) batched pickup vs.
              scattered solo on-demand runs
            </p>
          </div>
        </div>

        {/* Live Session Counters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-xl border border-white/10 bg-brand-charcoal-soft px-3 py-1.5">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Drops Today
            </span>
            <span
              data-testid="completed-drops-today"
              className="font-mono text-base font-extrabold text-white tabular-nums"
            >
              {completedDropsToday}
            </span>
          </div>
          <div className="rounded-xl border border-brand-orange/35 bg-brand-orange/15 px-3 py-1.5">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-brand-orange">
              <Award className="h-3 w-3" aria-hidden="true" />
              Session Bonus
            </span>
            <span
              data-testid="active-session-bonus"
              className="font-mono text-base font-extrabold text-brand-orange tabular-nums"
            >
              Rs {activeSessionBonusInr}
            </span>
          </div>
        </div>
      </div>

      {/* Comparison Body */}
      <div className="grid gap-4 p-5 lg:grid-cols-12">
        {/* Campus Pulse Wave Batch Highlight Card */}
        <div className="rounded-xl border border-brand-orange/50 bg-gradient-to-br from-brand-charcoal-soft to-brand-charcoal p-4 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-brand-orange px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-brand-charcoal">
              <Zap className="h-3 w-3" aria-hidden="true" />
              {campusPulse.label}
            </span>
            <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
              +{campusPulse.upliftPercent.toFixed(1)}% vs Solo
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <span className="block text-[11px] text-slate-400">Net Earnings</span>
              <p className="mt-0.5 font-mono text-2xl font-extrabold text-white tabular-nums">
                Rs {campusPulse.netHourlyInr.toFixed(1)}/hr
              </p>
              <span className="inline-block font-mono text-xs font-bold text-emerald-300 tabular-nums">
                (+{campusPulse.upliftPercent.toFixed(1)}%)
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-slate-400">Gate / Prep Wait</span>
              <p className="mt-0.5 font-mono text-2xl font-extrabold text-brand-orange tabular-nums">
                {campusPulse.waitMinutesPerOrder.toFixed(1)} min/order
              </p>
              <span className="inline-block font-mono text-xs font-bold text-emerald-300 tabular-nums">
                (-{campusPulse.waitReductionPercent}% wait)
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3 text-xs text-slate-200">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1">
              <Route className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
              {campusPulse.corridorLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1">
              <PackageCheck className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
              {earnings.targetBatchBags}-bag target batch
            </span>
          </div>
        </div>

        {/* Side-by-Side Comparison Bars + Solo Baseline */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.04] p-4 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {soloBaseline.label}
              </span>
              <p className="mt-0.5 text-xs text-slate-400">
                {soloBaseline.corridorLabel} · {soloBaseline.batchLabel}
              </p>
            </div>
            <div className="text-right font-mono text-xs text-slate-300 tabular-nums">
              <span className="font-bold text-white">
                Rs {Math.round(soloBaseline.netHourlyInr)}/hr
              </span>{" "}
              net ·{" "}
              <span className="font-bold text-amber-300">
                {soloBaseline.waitMinutesPerOrder.toFixed(1)} min/order
              </span>{" "}
              wait
            </div>
          </div>

          {/* Bar 1: Net Hourly Pay */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-300">Net Hourly Pay (INR/hr)</span>
              <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                Rs {campusPulse.netHourlyInr.toFixed(1)}/hr vs Rs{" "}
                {Math.round(soloBaseline.netHourlyInr)}/hr
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[11px] font-bold text-brand-orange">
                  Wave
                </span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-brand-orange transition-all"
                    style={{ width: `${pulseHourlyPct}%` }}
                  />
                </div>
                <span className="w-20 shrink-0 text-right font-mono text-[11px] font-bold text-white tabular-nums">
                  Rs {campusPulse.netHourlyInr.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[11px] font-medium text-slate-400">
                  Solo
                </span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-slate-500 transition-all"
                    style={{ width: `${soloHourlyPct}%` }}
                  />
                </div>
                <span className="w-20 shrink-0 text-right font-mono text-[11px] text-slate-300 tabular-nums">
                  Rs {Math.round(soloBaseline.netHourlyInr)}
                </span>
              </div>
            </div>
          </div>

          {/* Bar 2: Wait Time Per Order */}
          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1 font-semibold text-slate-300">
                <Clock className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
                Wait Time per Order (Lower is Better)
              </span>
              <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                -{campusPulse.waitReductionPercent}% Wait
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[11px] font-bold text-emerald-300">
                  Wave
                </span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all"
                    style={{ width: `${pulseWaitPct}%` }}
                  />
                </div>
                <span className="w-20 shrink-0 text-right font-mono text-[11px] font-bold text-emerald-300 tabular-nums">
                  {campusPulse.waitMinutesPerOrder.toFixed(1)} min
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[11px] font-medium text-slate-400">
                  Solo
                </span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-amber-400/70 transition-all"
                    style={{ width: `${soloWaitPct}%` }}
                  />
                </div>
                <span className="w-20 shrink-0 text-right font-mono text-[11px] text-slate-300 tabular-nums">
                  {soloBaseline.waitMinutesPerOrder.toFixed(1)} min
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
