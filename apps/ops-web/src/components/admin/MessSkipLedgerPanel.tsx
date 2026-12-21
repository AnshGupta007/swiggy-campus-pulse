"use client";

import React from "react";
import { Building2, Clock, IndianRupee, Receipt, Users, UtensilsCrossed } from "lucide-react";
import type { MessSkipAdminLedger } from "@/lib/types";
import {
  formatInr,
  formatInt,
  formatIstDateTime,
  safeNumber,
} from "./formatters";

interface MessSkipLedgerPanelProps {
  ledger: MessSkipAdminLedger;
  isLiveEngine: boolean;
}

function getEntryStatusClasses(status: string): string {
  if (status === "REDEEMED") {
    return "bg-status-green-soft text-status-green border-status-green/30";
  }
  if (status === "EXPIRED") {
    return "bg-status-red-soft text-status-red border-status-red/30";
  }
  return "bg-brand-orange-soft text-brand-orange-ink border-brand-orange/35";
}

export function MessSkipLedgerPanel({
  ledger,
  isLiveEngine,
}: MessSkipLedgerPanelProps) {
  const { rules } = ledger;
  const dailyHeadcount = safeNumber(ledger.dailyTotalHeadcount, 0);
  const dailyContractorProfit = safeNumber(ledger.totalContractorProfitDailyInr, 0);
  const dailyMessSaved = safeNumber(ledger.totalMessRawSavedDailyInr, 0);
  const dailyMessFund = safeNumber(ledger.totalMessFundDailyInr, 0);
  const dailyStudentCredit = safeNumber(ledger.totalStudentCreditDailyInr, 0);

  return (
    <section
      aria-labelledby="mess-skip-ledger-heading"
      data-testid="mess-skip-ledger-panel"
      className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-orange-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-orange-ink">
            <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
            Mess-Skip Daily Headcount &amp; Contractor Ledger
          </div>
          <h2
            id="mess-skip-ledger-heading"
            className="mt-2 text-lg font-extrabold tracking-tight text-brand-charcoal sm:text-xl"
          >
            Hostel Mess-Skip Profit Split ({formatInr(rules.contractorGainInr)}/skip) &amp; Credit Ledger
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Pre-notified skips ({">="} {formatInt(rules.cutoffHoursBeforeMeal)}h cutoff,{" "}
            {formatInt(rules.maxSkipsPerMonth)}/month cap, {formatInt(rules.creditExpiryDays)}-day expiry) prevent plate waste while paying contractors{" "}
            <span className="font-semibold text-brand-charcoal">
              {formatInr(rules.contractorGainInr)}/skip
            </span>
            .
          </p>
        </div>

        {/* Headline Contractor Profit Card */}
        <div
          data-testid="mess-contractor-profit-headline"
          className="rounded-2xl bg-brand-charcoal px-4 py-3 text-white shadow-sm"
        >
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Daily Contractor Net Profit
          </span>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-extrabold text-brand-orange tabular-nums">
              {formatInr(dailyContractorProfit)}
            </span>
            <span className="font-mono text-xs text-slate-300 tabular-nums">
              ({formatInt(dailyHeadcount)} skips × {formatInr(rules.contractorGainInr)})
            </span>
          </div>
        </div>
      </div>

      {/* Unit Economics Rules Strip */}
      <div
        data-testid="mess-unit-economics"
        className="mt-5 rounded-xl border border-brand-orange/30 bg-brand-orange-soft/45 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-orange/20 pb-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand-orange-ink">
            Per-Skip Unit Economics &amp; Policy Rules
          </h3>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-brand-charcoal tabular-nums">
            <Clock className="h-3.5 w-3.5 text-brand-orange-ink" aria-hidden="true" />
            {">="} {formatInt(rules.cutoffHoursBeforeMeal)}h cutoff ·{" "}
            {formatInt(rules.maxSkipsPerMonth)}/month cap ·{" "}
            {formatInt(rules.creditExpiryDays)}-day expiry
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-lg bg-surface p-2.5 shadow-sm">
            <span className="block text-[11px] font-medium text-slate-500">
              Mess Raw Saved
            </span>
            <span className="mt-0.5 block font-mono text-base font-extrabold text-brand-charcoal tabular-nums">
              {formatInr(rules.messSavedInr)}/skip
            </span>
          </div>
          <div className="rounded-lg border border-status-green/30 bg-status-green-soft/60 p-2.5 shadow-sm">
            <span className="block text-[11px] font-bold text-status-green">
              Contractor Net Profit
            </span>
            <span className="mt-0.5 block font-mono text-base font-extrabold text-status-green tabular-nums">
              {formatInr(rules.contractorGainInr)}/skip
            </span>
          </div>
          <div className="rounded-lg bg-surface p-2.5 shadow-sm">
            <span className="block text-[11px] font-medium text-slate-500">
              Hostel Mess Fund
            </span>
            <span className="mt-0.5 block font-mono text-base font-extrabold text-brand-charcoal tabular-nums">
              {formatInr(rules.messFundContributionInr)}/skip
            </span>
          </div>
          <div className="rounded-lg bg-surface p-2.5 shadow-sm">
            <span className="block text-[11px] font-medium text-slate-500">
              3P Brand Co-Fund
            </span>
            <span className="mt-0.5 block font-mono text-base font-extrabold text-brand-charcoal tabular-nums">
              {formatInr(rules.brandCoFundInr)}/skip
            </span>
          </div>
          <div className="rounded-lg bg-surface p-2.5 shadow-sm col-span-2 sm:col-span-1">
            <span className="block text-[11px] font-medium text-brand-orange-ink">
              Student CampusCredit
            </span>
            <span className="mt-0.5 block font-mono text-base font-extrabold text-brand-orange-ink tabular-nums">
              {formatInr(rules.studentCreditInr)}/skip
            </span>
          </div>
        </div>
      </div>

      {/* Daily Totals Summary */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-line bg-canvas p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Daily Total Skip Headcount</span>
            <Users className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          </div>
          <p
            data-testid="mess-daily-headcount"
            className="mt-1.5 font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums"
          >
            {formatInt(dailyHeadcount)} skips
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Verified residential hostel skips today
          </p>
        </div>

        <div className="rounded-xl border border-status-green/30 bg-status-green-soft/50 p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-status-green">
            <span>Daily Contractor Profit</span>
            <IndianRupee className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-status-green tabular-nums">
            {formatInr(dailyContractorProfit)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            Raw mess food saved: {formatInr(dailyMessSaved)}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-canvas p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Daily Hostel Mess Fund</span>
            <Building2 className="h-4 w-4 text-brand-charcoal" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums">
            {formatInr(dailyMessFund)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            {formatInr(rules.messFundContributionInr)}/skip retained for mess ops
          </p>
        </div>

        <div className="rounded-xl border border-line bg-canvas p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Student CampusCredit Issued</span>
            <Receipt className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-brand-orange-ink tabular-nums">
            {formatInr(dailyStudentCredit)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            Includes {formatInr(rules.brandCoFundInr)}/skip 3P co-fund
          </p>
        </div>
      </div>

      {/* Hostel-Level Headcount & Meal Breakdown Table */}
      <div className="mt-5">
        {ledger.hostels.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-canvas px-4 py-6 text-center text-sm text-slate-600">
            No hostel mess-skip records available.
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="hostel-mess-table-caption"
            className="overflow-x-auto rounded-xl border border-line bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-orange-ink"
          >
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <caption
                id="hostel-mess-table-caption"
                className="border-b border-line bg-canvas/80 px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                Hostel-Level Daily Headcount, Meal-Slot Breakdown &amp; Contractor Profit
              </caption>
              <thead>
                <tr className="border-b border-line bg-canvas/50 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th scope="col" className="px-4 py-3">
                    Campus Hostel / Site
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Eligibility
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Breakfast
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Lunch
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Snacks
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Dinner
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Daily Skips
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Contractor Profit
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ledger.hostels.map((hostel) => {
                  const breakdown = hostel.mealBreakdown ?? {
                    BREAKFAST: 0,
                    LUNCH: 0,
                    SNACKS: 0,
                    DINNER: 0,
                  };
                  return (
                    <tr
                      key={hostel.hostelId}
                      className={
                        hostel.eligible
                          ? "hover:bg-canvas/50"
                          : "bg-slate-50/80 text-slate-500"
                      }
                    >
                      <th scope="row" className="px-4 py-3 font-bold text-brand-charcoal">
                        <div>{hostel.hostelName}</div>
                        <span className="mt-0.5 block font-mono text-[11px] font-normal text-slate-500">
                          {hostel.hostelId} · {formatInt(hostel.monthlySkipHeadcount)} skips/mo
                        </span>
                      </th>
                      <td className="px-4 py-3">
                        {hostel.eligible ? (
                          <span className="inline-flex items-center rounded-full border border-status-green/30 bg-status-green-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-status-green">
                            HOSTEL ELIGIBLE
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-200/70 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                            PG_HUB INELIGIBLE
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatInt(breakdown.BREAKFAST)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatInt(breakdown.LUNCH)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatInt(breakdown.SNACKS)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatInt(breakdown.DINNER)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-brand-charcoal tabular-nums">
                        {formatInt(hostel.dailySkipHeadcount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-extrabold text-status-green tabular-nums">
                        {formatInr(hostel.contractorProfitDailyInr)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Mess-Skip Ledger Entries (includes live Port 4001 STU-101 rows when connected) */}
      <div className="mt-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-brand-charcoal">
            Recent Mess-Skip Ledger Entries
          </h3>
          <span className="font-mono text-[11px] font-semibold text-slate-500">
            {isLiveEngine
              ? "Merged with live Port 4001 GET /mess/credits/STU-101"
              : "Deterministic MessSkipLedgerEntry fixtures"}
          </span>
        </div>

        {ledger.recentEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-canvas px-4 py-6 text-center text-sm text-slate-600">
            No recent mess-skip ledger entries recorded yet.
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="mess-recent-entries-caption"
            className="overflow-x-auto rounded-xl border border-line bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-orange-ink"
          >
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <caption
                id="mess-recent-entries-caption"
                className="sr-only"
              >
                Recent student mess-skip credit ledger entries
              </caption>
              <thead>
                <tr className="border-b border-line bg-canvas/50 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th scope="col" className="px-4 py-2.5">
                    Credit ID
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Student
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Hostel
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Meal Slot
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Contractor Gain
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Student Credit
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Skipped At
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ledger.recentEntries.map((entry) => {
                  const displayStatus = entry.effectiveStatus ?? entry.status;
                  return (
                    <tr key={entry.creditId} className="hover:bg-canvas/50">
                      <th
                        scope="row"
                        className="px-4 py-2.5 font-mono text-xs font-bold text-brand-charcoal"
                      >
                        {entry.creditId}
                      </th>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-700">
                        {entry.studentId}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                        {entry.hostelId}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-semibold text-brand-charcoal">
                        {entry.mealSlot}{" "}
                        <span className="font-mono font-normal text-slate-500">
                          ({entry.mealDate})
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-bold text-status-green tabular-nums">
                        {formatInr(entry.contractorGainInr)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-bold text-brand-orange-ink tabular-nums">
                        {formatInr(entry.studentCreditInr)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${getEntryStatusClasses(
                            displayStatus
                          )}`}
                        >
                          {displayStatus}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatIstDateTime(entry.skippedAt)}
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
