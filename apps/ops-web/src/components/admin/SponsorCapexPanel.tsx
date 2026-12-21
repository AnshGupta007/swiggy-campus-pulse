"use client";

import React, { useState } from "react";
import { CheckCircle2, Eye, Layers, Megaphone, PlusCircle, XCircle } from "lucide-react";
import type { SponsorCapexSummary, SponsorSlot, SponsorSlotToggleBody } from "@/lib/types";
import {
  formatInr,
  formatInt,
  formatPercent,
  safeNumber,
} from "./formatters";

interface SponsorCapexPanelProps {
  sponsorCapex: SponsorCapexSummary;
  onToggleSlot: (
    body: SponsorSlotToggleBody
  ) => Promise<{ ok: boolean; error?: string }>;
}

export function SponsorCapexPanel({
  sponsorCapex,
  onToggleSlot,
}: SponsorCapexPanelProps) {
  const [busySlotIds, setBusySlotIds] = useState<Record<string, boolean>>({});
  const [brandDrafts, setBrandDrafts] = useState<Record<string, string>>({});

  const capexTarget = safeNumber(sponsorCapex.rackCapexTargetInr, 50000);
  const monthlyTotal = safeNumber(sponsorCapex.totalMonthlyCommitmentsInr, 0);
  const annualizedTotal = safeNumber(sponsorCapex.annualizedCommitmentsInr, 0);
  const recoveryPct = Math.min(
    100,
    Math.max(0, safeNumber(sponsorCapex.capexRecoveryPercent, 0))
  );
  const activeCount = safeNumber(sponsorCapex.activeSlotCount, 0);
  const totalCount = safeNumber(sponsorCapex.totalSlotCount, 0);

  async function handleToggle(slot: SponsorSlot) {
    if (busySlotIds[slot.slotId]) return;
    setBusySlotIds((prev) => ({ ...prev, [slot.slotId]: true }));

    try {
      const nextStatus: "ACTIVE" | "AVAILABLE" =
        slot.status === "ACTIVE" ? "AVAILABLE" : "ACTIVE";
      const customBrand = (brandDrafts[slot.slotId] ?? "").trim();

      const body: SponsorSlotToggleBody = {
        slotId: slot.slotId,
        status: nextStatus,
        ...(nextStatus === "ACTIVE" && customBrand.length > 0
          ? { brandName: customBrand }
          : {}),
      };

      const res = await onToggleSlot(body);
      if (res.ok && nextStatus === "ACTIVE") {
        setBrandDrafts((prev) => {
          const next = { ...prev };
          delete next[slot.slotId];
          return next;
        });
      }
    } finally {
      setBusySlotIds((prev) => ({ ...prev, [slot.slotId]: false }));
    }
  }

  return (
    <section
      aria-labelledby="sponsor-capex-heading"
      data-testid="sponsor-capex-panel"
      className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-orange-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-orange-ink">
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            3P Brand Wrap Sponsorships
          </div>
          <h2
            id="sponsor-capex-heading"
            className="mt-2 text-lg font-extrabold tracking-tight text-brand-charcoal sm:text-xl"
          >
            Gate Thermal Rack Wrap Slots &amp; Rs 50k Capex Recovery
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Exterior thermal rack wraps and cubby decals offset the{" "}
            <span className="font-semibold text-brand-charcoal">
              {formatInr(capexTarget)} (Rs 50k)
            </span>{" "}
            hardware capex per gate rack. Reserve or release slots below to simulate live coverage.
          </p>
        </div>

        <div className="rounded-2xl bg-brand-charcoal px-4 py-3 text-white shadow-sm">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Active Slot Occupancy
          </span>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span
              data-testid="sponsor-active-count"
              className="font-mono text-2xl font-extrabold text-brand-orange tabular-nums"
            >
              {formatInt(activeCount)} / {formatInt(totalCount)}
            </span>
            <span className="text-xs text-slate-300">slots active</span>
          </div>
        </div>
      </div>

      {/* Capex Summary & Progress Bar */}
      <div className="mt-5 rounded-xl border border-line bg-canvas p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <span className="block text-xs font-semibold text-slate-600">
              Rack Capex Target
            </span>
            <p
              data-testid="sponsor-capex-target"
              className="mt-1 font-mono text-xl font-extrabold text-brand-charcoal tabular-nums"
            >
              {formatInr(capexTarget)}{" "}
              <span className="text-xs font-bold text-slate-500">(Rs 50k)</span>
            </p>
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-600">
              Monthly Commitments
            </span>
            <p
              data-testid="sponsor-monthly-commitments"
              className="mt-1 font-mono text-xl font-extrabold text-brand-orange-ink tabular-nums"
            >
              {formatInr(monthlyTotal)}/mo
            </p>
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-600">
              Annualized Commitments
            </span>
            <p
              data-testid="sponsor-annualized-commitments"
              className="mt-1 font-mono text-xl font-extrabold text-brand-charcoal tabular-nums"
            >
              {formatInr(annualizedTotal)}/yr
            </p>
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-600">
              Capex Recovery
            </span>
            <p
              data-testid="sponsor-capex-recovery-pct"
              className="mt-1 font-mono text-xl font-extrabold text-status-green tabular-nums"
            >
              {formatPercent(recoveryPct, recoveryPct % 1 === 0 ? 0 : 1)}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-brand-charcoal">
              Monthly Sponsor Revenue vs. {formatInr(capexTarget)} Rack Capex
            </span>
            <span className="font-mono font-bold text-brand-charcoal tabular-nums">
              {formatInr(monthlyTotal)} / {formatInr(capexTarget)} (
              {formatPercent(recoveryPct, recoveryPct % 1 === 0 ? 0 : 1)})
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Thermal rack capex recovery percentage"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(recoveryPct)}
            className="h-3 w-full overflow-hidden rounded-full border border-line bg-white"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                recoveryPct >= 100 ? "bg-status-green" : "bg-brand-orange"
              }`}
              style={{ width: `${recoveryPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Interactive Sponsor Slot Cards */}
      <div className="mt-5">
        {sponsorCapex.slots.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-canvas px-4 py-6 text-center text-sm text-slate-600">
            No 3P rack wrap sponsorship slots configured.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {sponsorCapex.slots.map((slot) => {
              const isActive = slot.status === "ACTIVE";
              const isBusy = Boolean(busySlotIds[slot.slotId]);
              const draftInputId = `brand-draft-${slot.slotId}`;

              return (
                <article
                  key={slot.slotId}
                  data-testid={`sponsor-slot-card-${slot.slotId}`}
                  className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                    isActive
                      ? "border-status-green/35 bg-surface shadow-sm"
                      : "border-dashed border-brand-orange/60 bg-brand-orange-soft/30"
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-brand-charcoal px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                            {slot.rackId}
                          </span>
                          <span className="font-mono text-xs font-semibold text-slate-500">
                            {slot.slotId}
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-extrabold text-brand-charcoal">
                          {slot.brandName}
                        </h3>
                        <p className="text-xs font-medium text-slate-600">
                          {slot.category} · {slot.siteName}
                        </p>
                      </div>

                      <span
                        data-testid={`sponsor-slot-status-${slot.slotId}`}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                          isActive
                            ? "border-status-green/30 bg-status-green-soft text-status-green"
                            : "border-brand-orange/40 bg-brand-orange-soft text-brand-orange-ink"
                        }`}
                      >
                        {isActive ? (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Layers className="h-3 w-3" aria-hidden="true" />
                        )}
                        {slot.status}
                      </span>
                    </div>

                    <p className="mt-2.5 rounded-lg border border-line bg-canvas/80 px-3 py-2 text-xs text-slate-700">
                      <span className="font-semibold text-brand-charcoal">
                        Placement:
                      </span>{" "}
                      {slot.placement}
                    </p>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-lg bg-canvas px-2.5 py-2">
                        <span className="block text-[11px] text-slate-500">
                          Monthly Fee
                        </span>
                        <span className="font-mono text-sm font-extrabold text-brand-charcoal tabular-nums">
                          {formatInr(slot.monthlyFeeInr)}
                        </span>
                      </div>
                      <div className="rounded-lg bg-canvas px-2.5 py-2">
                        <span className="block text-[11px] text-slate-500">
                          Impressions/Day
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-brand-charcoal tabular-nums">
                          <Eye className="h-3 w-3 text-slate-500" aria-hidden="true" />
                          {formatInt(slot.dailyImpressions)}
                        </span>
                      </div>
                      <div className="rounded-lg bg-canvas px-2.5 py-2">
                        <span className="block text-[11px] text-slate-500">
                          Term
                        </span>
                        <span className="font-mono text-sm font-extrabold text-brand-charcoal tabular-nums">
                          {formatInt(slot.termMonths)} mo
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Interactive Reserve / Release Controls */}
                  <div className="mt-4 border-t border-line pt-3">
                    {!isActive ? (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                        <div className="flex-1">
                          <label
                            htmlFor={draftInputId}
                            className="block text-[11px] font-semibold text-slate-600"
                          >
                            Brand Name (optional)
                          </label>
                          <input
                            id={draftInputId}
                            type="text"
                            maxLength={64}
                            value={brandDrafts[slot.slotId] ?? ""}
                            onChange={(e) =>
                              setBrandDrafts((prev) => ({
                                ...prev,
                                [slot.slotId]: e.target.value,
                              }))
                            }
                            placeholder="Red Bull Campus Drop"
                            className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium text-brand-charcoal placeholder:text-slate-400 focus:border-brand-orange-ink focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleToggle(slot)}
                          disabled={isBusy}
                          data-testid={`toggle-sponsor-${slot.slotId}`}
                          className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-extrabold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:opacity-60"
                        >
                          <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          {isBusy ? "Reserving..." : "Reserve Wrap Slot"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-500">
                          Contracted at {formatInr(slot.monthlyFeeInr * slot.termMonths)} total term value
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleToggle(slot)}
                          disabled={isBusy}
                          data-testid={`toggle-sponsor-${slot.slotId}`}
                          className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3.5 py-1.5 text-xs font-bold text-brand-charcoal transition hover:border-status-red/50 hover:bg-status-red-soft hover:text-status-red disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          {isBusy ? "Updating..." : "Release Slot"}
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
