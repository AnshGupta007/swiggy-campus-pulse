"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, Flame, PackageCheck, Users, Zap } from "lucide-react";
import { usePulse } from "@/lib/pulse-store";
import { WAVE_DISPLAY_META } from "@/lib/fixtures";
import { formatInr } from "@/lib/contracts";

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function WaveCountdownBanner() {
  const {
    selectedSite,
    activeWaveForSite,
    waveCountdowns,
    cartCount,
    setCartOpen,
  } = usePulse();

  const meta = WAVE_DISPLAY_META[activeWaveForSite.waveId];
  const secondsLeft = waveCountdowns[activeWaveForSite.waveId] ?? 8 * 60;
  const minsLeftRounded = Math.max(1, Math.ceil(secondsLeft / 60));
  const targetSlots = Math.max(5, activeWaveForSite.ordersCount);
  const batchRatio = Math.min(100, (activeWaveForSite.ordersCount / 5) * 100);
  const gateMarkerPct = (3 / 5) * 100; // Hard 3.0x Auto-Fallback Gate at 60%
  const targetMarkerPct = (4.5 / 5) * 100; // 4.5x target batch at 90%

  const isFallback = activeWaveForSite.status === "FALLBACK_ECO";
  const isGateCleared = activeWaveForSite.ordersCount >= activeWaveForSite.minBatch;
  const waveTitle = meta?.label ?? `${activeWaveForSite.windowTime} ${selectedSite.name} Wave`;

  return (
    <section
      aria-label="Live campus drop wave"
      className="on-dark relative overflow-hidden rounded-3xl bg-brand-charcoal p-5 text-white shadow-card sm:p-6"
    >
      {/* Subtle geometric accent ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none -right-14 -top-14 absolute h-48 w-48 rounded-full border-[22px] border-brand-orange/15"
      />

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white">
          {isFallback ? (
            <>
              <AlertTriangle className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
              <span>Eco Saver fallback active</span>
            </>
          ) : (
            <>
              <span className="h-2 w-2 rounded-full bg-[#4CE09B]" aria-hidden="true" />
              <span>15-min wave window live</span>
            </>
          )}
        </div>

        {!isFallback ? (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-orange px-3 py-1 text-xs font-extrabold tabular-nums text-brand-charcoal">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{formatTimer(secondsLeft)} left</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
            <span>Below 3.0x gate</span>
          </div>
        )}
      </div>

      <div className="relative mt-4">
        <h1 className="text-xl font-extrabold leading-tight tracking-tight text-white sm:text-2xl">
          {isFallback
            ? `${waveTitle}: ${activeWaveForSite.ordersCount}/3 orders — switched to Eco Saver`
            : `${waveTitle}: ${activeWaveForSite.ordersCount}/${targetSlots} orders locked`}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-white/85">
          {isFallback
            ? "Fewer than 3 orders joined before cutoff, so routing switched automatically to solo Eco Saver (₹29 delivery, ₹12 packaging)."
            : `${minsLeftRounded} min left for ₹0 delivery, ₹0 packaging, flat ₹5 campus fee, and +₹10 DineCash on every order.`}
        </p>
      </div>

      {/* Batching progress bar with 3.0x Gate & 4.5x Target markers */}
      <div className="relative mt-5">
        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-white/80">
          <span className="flex items-center gap-1.5">
            {isGateCleared ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#4CE09B]" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
            )}
            <span>
              {isGateCleared
                ? `3.0x batch gate cleared (${activeWaveForSite.ordersCount}.0x)`
                : `Need ${Math.max(0, 3 - activeWaveForSite.ordersCount)} more to unlock ₹0 delivery`}
            </span>
          </span>
          <span className="tabular-nums text-white">Target {activeWaveForSite.targetBatch}x</span>
        </div>

        <div
          role="progressbar"
          aria-label="Orders locked toward 5-order wave target"
          aria-valuenow={activeWaveForSite.ordersCount}
          aria-valuemin={0}
          aria-valuemax={targetSlots}
          className="relative h-3 w-full overflow-hidden rounded-full bg-white/15"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isFallback ? "bg-[#F59E0B]" : "bg-brand-orange"
            }`}
            style={{ width: `${batchRatio}%` }}
          />
          <span
            aria-hidden="true"
            title="Hard 3.0x Auto-Fallback Gate"
            style={{ left: `${gateMarkerPct}%` }}
            className="absolute top-0 h-full w-0.5 bg-white/85"
          />
          <span
            aria-hidden="true"
            title="4.5x Target Batch"
            style={{ left: `${targetMarkerPct}%` }}
            className="absolute top-0 h-full w-0.5 border-l border-dashed border-white/80"
          />
        </div>

        <div className="relative mt-1.5 h-4 text-[11px] font-medium text-white/70 tabular-nums">
          <span className="absolute left-0">0</span>
          <span className="absolute -translate-x-1/2" style={{ left: `${gateMarkerPct}%` }}>
            3.0x gate
          </span>
          <span className="absolute right-0">4.5x target</span>
        </div>
      </div>

      {/* Wave Economic Pills & Primary Actions */}
      <div className="relative mt-5 flex flex-wrap items-center gap-2 text-xs font-semibold">
        <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-white">
          <Zap className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
          {isFallback ? "₹29 Eco del" : "₹0 delivery"}
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-white">
          <PackageCheck className="h-3.5 w-3.5 text-[#4CE09B]" aria-hidden="true" />
          Locker {selectedSite.gateRackId}
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-white tabular-nums">
          <Flame className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
          {isFallback ? "₹0 DineCash" : `+${formatInr(10)} DineCash`}
        </span>
      </div>

      <div className="relative mt-5 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
        <button
          type="button"
          onClick={() => {
            if (cartCount > 0) {
              setCartOpen(true);
            } else {
              document.getElementById("wave-partner-feed")?.scrollIntoView({ behavior: "smooth" });
            }
          }}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-extrabold text-brand-charcoal transition-opacity hover:opacity-95 sm:px-5"
        >
          <span>{cartCount > 0 ? `Open cart (${cartCount})` : "Join this wave"}</span>
        </button>

        <Link
          href="/copilot"
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/25 bg-white/5 px-3.5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white/10 sm:px-4"
        >
          <Users className="h-4 w-4 shrink-0 text-brand-orange" aria-hidden="true" />
          <span>Split squad</span>
        </Link>

        <Link
          href={`/pickup/${activeWaveForSite.waveId}`}
          className="col-span-2 inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/20 px-3.5 py-2 text-xs font-bold text-white/90 hover:bg-white/10 sm:col-span-1 sm:min-h-[44px]"
        >
          <span>View thermal rack pass</span>
        </Link>
      </div>
    </section>
  );
}
