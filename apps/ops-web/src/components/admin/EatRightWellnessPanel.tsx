"use client";

import React from "react";
import { Award, Coins, Flame, HeartPulse, Sparkles } from "lucide-react";
import type { EatRightWellnessMetrics } from "@/lib/types";
import {
  formatDecimal,
  formatInr,
  formatInt,
  formatPercent,
  safeNumber,
} from "./formatters";

interface EatRightWellnessPanelProps {
  metrics: EatRightWellnessMetrics;
}

export function EatRightWellnessPanel({ metrics }: EatRightWellnessPanelProps) {
  const avgScore = Math.min(100, Math.max(0, safeNumber(metrics.avgEatRightScore, 0)));
  const avgProtein = safeNumber(metrics.avgProteinGramsPerOrder, 0);
  const adoptionPct = Math.min(
    100,
    Math.max(0, safeNumber(metrics.healthyAnd99AdoptionPercent, 0))
  );
  const dineCashPerOrder = safeNumber(metrics.dineCashEarnedPerOrderInr, 10);
  const dineCashVelocity = safeNumber(metrics.totalDineCashVelocityInr, 0);
  const eatRightOrders = safeNumber(metrics.eatRightOrdersCount, 0);
  const store99Orders = safeNumber(metrics.store99OrdersCount, 0);
  const totalTrackedOrders = eatRightOrders + store99Orders;

  return (
    <section
      aria-labelledby="eatright-wellness-heading"
      data-testid="eatright-wellness-panel"
      className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-status-green-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-status-green">
            <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
            EatRight Campus Wellness
          </div>
          <h2
            id="eatright-wellness-heading"
            className="mt-2 text-lg font-extrabold tracking-tight text-brand-charcoal sm:text-xl"
          >
            Nutrition Quality, 99-Store Adoption &amp; DineCash Velocity
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Tracks macro-balanced EatRight bowls alongside student-friendly Rs 99 meal combos and Rs {formatInt(dineCashPerOrder)}/order DineCash rewards.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-canvas px-3.5 py-2 text-right">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Active Wave Order Mix
          </span>
          <span className="font-mono text-sm font-extrabold text-brand-charcoal tabular-nums">
            {formatInt(eatRightOrders)} EatRight · {formatInt(store99Orders)} 99-Store
          </span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {/* Avg EatRight Score (0-100) */}
        <div className="rounded-xl border border-status-green/25 bg-status-green-soft/50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-status-green">
            <span>Avg EatRight Score</span>
            <Award className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              data-testid="eatright-avg-score"
              className="font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums"
            >
              {formatDecimal(avgScore, 1)}
            </span>
            <span className="font-mono text-xs font-bold text-slate-500">/ 100</span>
          </div>
          <div
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/80"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-status-green"
              style={{ width: `${avgScore}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-600">
            Nutrient density across wave baskets
          </p>
        </div>

        {/* Avg Protein / Order */}
        <div className="rounded-xl border border-line bg-canvas p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Avg Protein / Order</span>
            <Flame className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          </div>
          <p
            data-testid="eatright-avg-protein"
            className="mt-1.5 font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums"
          >
            {formatDecimal(avgProtein, 1)} g
          </p>
          <p className="mt-2 text-[11px] text-slate-600">
            High-protein bowls &amp; millet combos
          </p>
        </div>

        {/* Healthy & 99-Store Wave Adoption */}
        <div className="rounded-xl border border-line bg-canvas p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Healthy &amp; 99-Store Adoption</span>
            <Sparkles className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          </div>
          <p
            data-testid="eatright-adoption-pct"
            className="mt-1.5 font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums"
          >
            {formatPercent(adoptionPct, 1)}
          </p>
          <p className="mt-2 text-[11px] text-slate-600 tabular-nums">
            {formatInt(totalTrackedOrders)} active wave meals tracked
          </p>
        </div>

        {/* Campus DineCash Velocity */}
        <div className="rounded-xl border border-brand-orange/35 bg-brand-orange-soft/60 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-brand-orange-ink">
            <span>Campus DineCash Velocity</span>
            <Coins className="h-4 w-4" aria-hidden="true" />
          </div>
          <p
            data-testid="eatright-dinecash-velocity"
            className="mt-1.5 font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums"
          >
            {formatInr(dineCashVelocity)}
          </p>
          <p className="mt-2 text-[11px] font-semibold text-brand-orange-ink tabular-nums">
            {formatInr(dineCashPerOrder)}/order earned per wave drop
          </p>
        </div>
      </div>

      {/* Breakdown Strip */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas/70 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="text-slate-500">EatRight Kitchen Orders: </span>
            <span className="font-mono font-bold text-brand-charcoal tabular-nums">
              {formatInt(eatRightOrders)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">99-Store Value Combos: </span>
            <span className="font-mono font-bold text-brand-charcoal tabular-nums">
              {formatInt(store99Orders)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">DineCash Accrual Rate: </span>
            <span className="font-mono font-bold text-brand-orange-ink tabular-nums">
              {formatInr(dineCashPerOrder)} / order
            </span>
          </div>
        </div>
        <span className="font-mono text-[11px] font-semibold text-status-green">
          Zero Packaging Fee · Rs 0 Wave Delivery
        </span>
      </div>
    </section>
  );
}
