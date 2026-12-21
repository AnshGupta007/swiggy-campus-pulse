"use client";

import React from "react";
import { Info, Sparkles, TrendingDown } from "lucide-react";
import { AccessibleSwitch } from "@/components/AccessibleSwitch";
import { PRICING_RULES, formatInr } from "@/lib/contracts";
import { calculateCheckoutBenchmark } from "@/lib/pricing";
import { usePulse } from "@/lib/pulse-store";

export function CheckoutComparisonCard() {
  const { availableMessCreditInr, applyMessCredit, setApplyMessCredit } = usePulse();
  const creditToApply = applyMessCredit
    ? Math.min(availableMessCreditInr, PRICING_RULES.MESS_SKIP_STUDENT_CREDIT_INR)
    : 0;

  const bill = calculateCheckoutBenchmark({ applyMessCreditInr: creditToApply });
  const pulseBarWidth = Math.max(
    18,
    Math.min(100, (bill.campusPulse.totalInr / bill.zomatoSolo.totalInr) * 100)
  );

  return (
    <section
      aria-label="Transparent checkout comparison"
      className="rounded-3xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-brand-charcoal">
            Transparent checkout comparison
          </h2>
          <p className="mt-0.5 text-xs text-[#4A4A58]">
            Same ₹195 meal basket, zero hidden fees.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-status-green-soft px-3 py-1 text-xs font-extrabold tabular-nums text-status-green">
          <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
          -{bill.savingsPercent.toFixed(1)}% ({formatInr(bill.savingsInr, { alwaysShowDecimals: true })} saved)
        </span>
      </div>

      {/* Visual Bar Comparison */}
      <div className="mt-4 space-y-3">
        <div>
          <div className="mb-1 flex items-baseline justify-between text-xs">
            <span className="font-extrabold text-brand-charcoal">Swiggy Campus Pulse</span>
            <span className="text-base font-extrabold tabular-nums text-status-green">
              {formatInr(bill.campusPulse.totalInr, { alwaysShowDecimals: true })}
            </span>
          </div>
          <div className="h-3.5 w-full overflow-hidden rounded-full bg-canvas">
            <div
              className="h-full rounded-full bg-brand-orange transition-all duration-300"
              style={{ width: `${pulseBarWidth}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-baseline justify-between text-xs">
            <span className="font-semibold text-[#4A4A58]">Zomato Solo baseline</span>
            <span className="text-sm font-bold tabular-nums text-[#4A4A58] line-through">
              {formatInr(bill.zomatoSolo.totalInr, { alwaysShowDecimals: true })}
            </span>
          </div>
          <div className="h-3.5 w-full overflow-hidden rounded-full bg-canvas">
            <div className="h-full w-full rounded-full bg-[#B7B7C7]" />
          </div>
        </div>
      </div>

      {/* Exact Line-Item Fee Table */}
      <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-canvas p-3.5 text-xs tabular-nums">
        <div className="space-y-1.5">
          <p className="font-extrabold text-brand-charcoal">Campus Pulse</p>
          <p className="flex justify-between gap-2 text-[#3D3D4A]">
            <span>Item</span>
            <span>{formatInr(bill.campusPulse.itemSubtotalInr, { alwaysShowDecimals: true })}</span>
          </p>
          <p className="flex justify-between gap-2 font-bold text-status-green">
            <span>Delivery</span>
            <span>₹0.00</span>
          </p>
          <p className="flex justify-between gap-2 font-bold text-status-green">
            <span>Packaging</span>
            <span>₹0.00</span>
          </p>
          <p className="flex justify-between gap-2 text-[#3D3D4A]">
            <span>Campus fee</span>
            <span>{formatInr(bill.campusPulse.flatCampusFeeInr, { alwaysShowDecimals: true })}</span>
          </p>
          <p className="flex justify-between gap-2 text-[#3D3D4A]">
            <span>GST + Cess</span>
            <span>
              {formatInr(bill.campusPulse.deliveryGstInr + bill.campusPulse.gigWelfareCessInr, {
                alwaysShowDecimals: true,
              })}
            </span>
          </p>
          {bill.campusPulse.messCreditAppliedInr > 0 ? (
            <p className="flex justify-between gap-2 font-bold text-status-green">
              <span>Mess credit</span>
              <span>-{formatInr(bill.campusPulse.messCreditAppliedInr, { alwaysShowDecimals: true })}</span>
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5 border-l border-line pl-3">
          <p className="font-bold text-[#4A4A58]">Zomato Solo</p>
          <p className="flex justify-between gap-2 text-[#4A4A58]">
            <span>Item</span>
            <span>{formatInr(bill.zomatoSolo.itemSubtotalInr, { alwaysShowDecimals: true })}</span>
          </p>
          <p className="flex justify-between gap-2 text-[#4A4A58]">
            <span>Delivery</span>
            <span>{formatInr(bill.zomatoSolo.deliveryFeeInr, { alwaysShowDecimals: true })}</span>
          </p>
          <p className="flex justify-between gap-2 text-[#4A4A58]">
            <span>Packaging</span>
            <span>{formatInr(bill.zomatoSolo.packagingFeeInr, { alwaysShowDecimals: true })}</span>
          </p>
          <p className="flex justify-between gap-2 text-[#4A4A58]">
            <span>Platform fee</span>
            <span>{formatInr(bill.zomatoSolo.platformFeeInr, { alwaysShowDecimals: true })}</span>
          </p>
          <p className="flex justify-between gap-2 text-[#4A4A58]">
            <span>GST + Cess</span>
            <span>
              {formatInr(bill.zomatoSolo.deliveryGstInr + bill.zomatoSolo.gigWelfareCessInr, {
                alwaysShowDecimals: true,
              })}
            </span>
          </p>
        </div>
      </div>

      {/* DineCash Bonus & Optional Mess-Skip Credit Toggle */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-orange-soft px-3.5 py-2.5 text-xs">
        <span className="flex items-center gap-1.5 font-extrabold text-brand-orange-ink">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          +{formatInr(bill.campusPulse.dineCashEarnedInr)} DineCash earned
        </span>
        <span className="font-bold tabular-nums text-brand-charcoal">
          Net value {formatInr(bill.campusPulse.effectiveAfterDineCashInr, { alwaysShowDecimals: true })}
        </span>
      </div>

      {availableMessCreditInr > 0 ? (
        <div className="mt-3 rounded-2xl border border-line bg-canvas px-3.5 py-1.5">
          <AccessibleSwitch
            id="copilot-mess-credit-switch"
            checked={applyMessCredit}
            onChange={setApplyMessCredit}
            label={`Apply -₹${Math.min(availableMessCreditInr, PRICING_RULES.MESS_SKIP_STUDENT_CREDIT_INR)} Mess-Skip credit`}
            description="Reduces payable total instantly in integer paise"
            tone="charcoal"
          />
        </div>
      ) : null}

      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-snug text-[#4A4A58]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Exact savings vs. ₹267.59 solo baseline is -{bill.grossSavingsPercent.toFixed(1)}% before
          DineCash (5% Delivery GST applies to ₹0 wave delivery; 3% Gig Welfare Cess on ₹5 flat fee).
        </span>
      </p>
    </section>
  );
}
