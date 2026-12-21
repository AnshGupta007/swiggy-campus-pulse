"use client";

import React from "react";
import { BarChart3, RefreshCw, ShieldAlert } from "lucide-react";
import { useOps } from "@/components/ops/OpsProvider";
import { GateCongestionPanel } from "./GateCongestionPanel";
import { EatRightWellnessPanel } from "./EatRightWellnessPanel";
import { MessSkipLedgerPanel } from "./MessSkipLedgerPanel";
import { SponsorCapexPanel } from "./SponsorCapexPanel";
import { formatInr, formatInt, formatPercent, safeNumber } from "./formatters";

function AdminLoadingSkeleton() {
  return (
    <div
      data-testid="admin-loading-skeleton"
      aria-busy="true"
      aria-label="Loading Campus Admin Portal"
      className="space-y-6"
    >
      <div className="h-28 animate-pulse rounded-2xl border border-line bg-surface p-6" />
      <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface p-6" />
      <div className="h-56 animate-pulse rounded-2xl border border-line bg-surface p-6" />
      <div className="h-96 animate-pulse rounded-2xl border border-line bg-surface p-6" />
      <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface p-6" />
    </div>
  );
}

export function AdminPortalView() {
  const {
    data,
    loading,
    error,
    selectedSiteId,
    refreshBootstrap,
    toggleSponsorSlot,
  } = useOps();

  if (loading && !data) {
    return <AdminLoadingSkeleton />;
  }

  if (!data) {
    return (
      <section
        data-testid="admin-empty-state"
        className="rounded-2xl border border-line bg-surface p-8 text-center shadow-card"
      >
        <ShieldAlert
          className="mx-auto h-10 w-10 text-brand-orange-ink"
          aria-hidden="true"
        />
        <h1 className="mt-3 text-xl font-extrabold text-brand-charcoal">
          Campus Admin, Mess &amp; 3P Sponsor Portal Unavailable
        </h1>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
          {error ??
            "Could not load campus telemetry, mess-skip ledger, or 3P sponsorship inventory."}
        </p>
        <button
          type="button"
          onClick={() => void refreshBootstrap(selectedSiteId)}
          disabled={loading}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-extrabold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Retry Loading Admin Data
        </button>
      </section>
    );
  }

  const isLiveEngine = data.connectionStatus === "LIVE_WAVE_ENGINE";

  return (
    <div className="space-y-6" data-testid="admin-portal-view">
      {/* Page Header */}
      <section className="rounded-2xl border border-line bg-brand-charcoal p-5 text-white shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-orange/20 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-brand-orange">
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Admin, Mess &amp; 3P Portal
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Campus Admin, Mess-Skip &amp; 3P Sponsor Portal
            </h1>
            <p className="mt-1 max-w-2xl text-xs text-slate-300 sm:text-sm">
              Real-time hostel gate bike reduction, EatRight nutrition &amp; DineCash velocity, Rs 35/skip contractor ledger, and Rs 50k thermal rack wrap sponsorships.
            </p>
          </div>

          {/* Quick 4-Metric Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-brand-charcoal-soft px-3 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Bike Reduction
              </span>
              <span className="mt-0.5 block font-mono text-lg font-extrabold text-brand-orange tabular-nums">
                ~{formatPercent(safeNumber(data.gateCongestion.headlineBikeReductionPercent, 0))}
              </span>
            </div>
            <div className="rounded-xl border border-white/10 bg-brand-charcoal-soft px-3 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                EatRight Score
              </span>
              <span className="mt-0.5 block font-mono text-lg font-extrabold text-emerald-300 tabular-nums">
                {safeNumber(data.eatRightWellness.avgEatRightScore, 0).toFixed(1)}/100
              </span>
            </div>
            <div className="rounded-xl border border-white/10 bg-brand-charcoal-soft px-3 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Mess Contractor
              </span>
              <span className="mt-0.5 block font-mono text-lg font-extrabold text-white tabular-nums">
                {formatInr(data.messSkipLedger.totalContractorProfitDailyInr)}/d
              </span>
            </div>
            <div className="rounded-xl border border-white/10 bg-brand-charcoal-soft px-3 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Capex Covered
              </span>
              <span className="mt-0.5 block font-mono text-lg font-extrabold text-brand-orange tabular-nums">
                {formatPercent(safeNumber(data.sponsorCapex.capexRecoveryPercent, 0))} ({formatInt(data.sponsorCapex.activeSlotCount)}/{formatInt(data.sponsorCapex.totalSlotCount)})
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 1. Gate Congestion Tracker */}
      <GateCongestionPanel
        metrics={data.gateCongestion}
        selectedSiteId={selectedSiteId}
      />

      {/* 2. EatRight Campus Wellness Metrics */}
      <EatRightWellnessPanel metrics={data.eatRightWellness} />

      {/* 3. Mess-Skip Daily Headcount & Contractor Profit Ledger */}
      <MessSkipLedgerPanel
        ledger={data.messSkipLedger}
        isLiveEngine={isLiveEngine}
      />

      {/* 4. 3P Brand Wrap Sponsorship Slot View */}
      <SponsorCapexPanel
        sponsorCapex={data.sponsorCapex}
        onToggleSlot={toggleSponsorSlot}
      />
    </div>
  );
}
