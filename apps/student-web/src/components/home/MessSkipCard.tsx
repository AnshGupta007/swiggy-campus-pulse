"use client";

import React, { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Clock, Info, Sparkles } from "lucide-react";
import { AccessibleSwitch } from "@/components/AccessibleSwitch";
import { useToast } from "@/components/ToastProvider";
import { PRICING_RULES, formatInr, type MealSlot } from "@/lib/contracts";
import { MEAL_SLOT_CONFIG } from "@/lib/fixtures";
import { usePulse } from "@/lib/pulse-store";

function formatCutoff(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m to meal`;
  return `${h}h ${m}m to meal`;
}

export function MessSkipCard() {
  const { selectedSite, messSkipCredits, availableMessCreditInr, skipMealSlot } = usePulse();
  const { pushToast } = useToast();
  const [selectedSlot, setSelectedSlot] = useState<MealSlot>("DINNER");
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isPgHub = selectedSite.type === "PG_HUB";
  const slotConfig = MEAL_SLOT_CONFIG.find((m) => m.slot === selectedSlot) ?? MEAL_SLOT_CONFIG[0]!;
  const isAlreadySkipped = messSkipCredits.some(
    (c) => c.hostelId === selectedSite.siteId && c.mealSlot === selectedSlot
  );
  const skipsUsed = messSkipCredits.length;

  const handleToggle = async (checked: boolean) => {
    if (!checked || isAlreadySkipped || isPgHub || !slotConfig.eligible || submitting) return;
    setSubmitting(true);
    const result = await skipMealSlot(selectedSlot);
    setSubmitting(false);
    pushToast(result.message, result.ok ? "success" : "warning");
  };

  return (
    <section
      aria-label="Mess-Skip credit booster"
      className="flex flex-col justify-between rounded-3xl border border-line bg-surface p-5 shadow-card"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-status-green-soft px-2.5 py-1 text-xs font-bold text-status-green">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mess-Skip booster</span>
          </div>
          <span className="text-xs font-semibold tabular-nums text-[#4A4A58]">
            {skipsUsed}/{PRICING_RULES.MESS_SKIP_MAX_PER_MONTH} skips this month
          </span>
        </div>

        <h2 className="mt-3 text-lg font-extrabold leading-snug text-brand-charcoal">
          Skip {slotConfig.label.toLowerCase()}, get ₹45 CampusCredit
        </h2>

        {isPgHub ? (
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-line bg-canvas p-3.5 text-xs text-[#3D3D4A]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#4A4A58]" aria-hidden="true" />
            <p className="leading-relaxed">
              You selected <strong>{selectedSite.name}</strong> (PG hub). Mess-Skip credits are only
              available for residential hostels with partnered mess halls. Switch to Block A, B, or C
              above to enable it.
            </p>
          </div>
        ) : (
          <>
            {/* Meal slot selector chips */}
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Select mess meal slot">
              {MEAL_SLOT_CONFIG.map((cfg) => {
                const skipped = messSkipCredits.some(
                  (c) => c.hostelId === selectedSite.siteId && c.mealSlot === cfg.slot
                );
                const active = selectedSlot === cfg.slot;
                return (
                  <button
                    key={cfg.slot}
                    type="button"
                    onClick={() => setSelectedSlot(cfg.slot)}
                    className={`min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      active
                        ? "border-brand-charcoal bg-brand-charcoal text-white"
                        : "border-line bg-canvas text-[#3D3D4A] hover:border-[#B5B5C6]"
                    }`}
                  >
                    <span>{cfg.slot === "DINNER" ? "Dinner" : cfg.slot === "BREAKFAST" ? "Breakfast" : cfg.slot === "LUNCH" ? "Lunch" : "Snacks"}</span>
                    {skipped ? (
                      <span className={`ml-1.5 ${active ? "text-[#4CE09B]" : "text-status-green"}`}>
                        ✓
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* 2h cutoff timer row */}
            <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-line bg-canvas px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-brand-charcoal">
                <Clock
                  className={`h-3.5 w-3.5 ${
                    slotConfig.eligible ? "text-status-green" : "text-status-amber"
                  }`}
                  aria-hidden="true"
                />
                {slotConfig.timeLabel}
              </span>
              <span
                className={`font-bold tabular-nums ${
                  slotConfig.eligible ? "text-status-green" : "text-status-amber"
                }`}
              >
                {slotConfig.eligible
                  ? `${formatCutoff(slotConfig.cutoffMinutesLeft)} · Open`
                  : `${formatCutoff(slotConfig.cutoffMinutesLeft)} · < 2h locked`}
              </span>
            </div>

            {/* Native accessible toggle switch */}
            <div className="mt-3 rounded-2xl border border-line bg-surface px-3.5 py-2">
              <AccessibleSwitch
                id="mess-skip-switch"
                checked={isAlreadySkipped}
                disabled={isAlreadySkipped || !slotConfig.eligible || submitting}
                onChange={handleToggle}
                label={
                  isAlreadySkipped
                    ? `${slotConfig.label} skipped · ₹45 credited`
                    : slotConfig.eligible
                      ? `Skip ${slotConfig.label} → +₹45 credit`
                      : "Cutoff passed (skip ≥ 2h prior)"
                }
                description={
                  isAlreadySkipped
                    ? "Liquid CampusCredit auto-applied on your next wave checkout."
                    : "Must toggle at least 2 hours before meal service."
                }
              />
            </div>
          </>
        )}
      </div>

      {/* Wallet & transparent economics disclosure */}
      <div className="mt-4 space-y-2 border-t border-line pt-3">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-brand-charcoal">
            <CheckCircle2 className="h-3.5 w-3.5 text-status-green" aria-hidden="true" />
            Available CampusCredit
          </span>
          <span className="text-sm font-extrabold tabular-nums text-status-green">
            {formatInr(availableMessCreditInr)}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowBreakdown((v) => !v)}
          aria-expanded={showBreakdown}
          className="flex min-h-[36px] w-full items-center justify-between rounded-xl px-1 text-xs font-semibold text-brand-orange-ink hover:bg-brand-orange-soft/60"
        >
          <span>How ₹65 mess savings turn into ₹45 credit</span>
          {showBreakdown ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {showBreakdown ? (
          <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-canvas p-3 text-xs tabular-nums">
            <div>
              <dt className="text-[#4A4A58]">Mess food saved</dt>
              <dd className="font-bold text-brand-charcoal">₹{PRICING_RULES.MESS_SKIP_SAVED_INR}</dd>
            </div>
            <div>
              <dt className="text-[#4A4A58]">Contractor keeps</dt>
              <dd className="font-bold text-brand-charcoal">
                ₹{PRICING_RULES.MESS_SKIP_CONTRACTOR_GAIN_INR} net
              </dd>
            </div>
            <div>
              <dt className="text-[#4A4A58]">Mess fund + brand</dt>
              <dd className="font-bold text-brand-charcoal">
                ₹{PRICING_RULES.MESS_SKIP_FUND_CONTRIBUTION_INR} + ₹{PRICING_RULES.MESS_SKIP_BRAND_COFUND_INR}
              </dd>
            </div>
            <div>
              <dt className="text-[#4A4A58]">Student gets</dt>
              <dd className="font-extrabold text-status-green">
                ₹{PRICING_RULES.MESS_SKIP_STUDENT_CREDIT_INR} liquid
              </dd>
            </div>
          </dl>
        ) : null}
      </div>
    </section>
  );
}
