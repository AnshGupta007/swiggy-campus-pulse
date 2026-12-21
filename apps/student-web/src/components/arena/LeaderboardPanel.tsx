"use client";

import React, { useState } from "react";
import { Award, ShieldCheck } from "lucide-react";
import { formatInr } from "@/lib/contracts";
import { HOSTEL_LEADERBOARD, STUDENT_LEADERBOARD } from "@/lib/fixtures";

export function LeaderboardPanel() {
  const [scope, setScope] = useState<"HOSTELS" | "STUDENTS">("HOSTELS");
  const rows = scope === "HOSTELS" ? HOSTEL_LEADERBOARD : STUDENT_LEADERBOARD;

  return (
    <section
      aria-label="EatRight campus leaderboard"
      className="rounded-3xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-brand-charcoal">
            <Award className="h-5 w-5 text-brand-orange-ink" aria-hidden="true" />
            EatRight Campus Leaderboard
          </h2>
          <p className="mt-0.5 text-xs text-[#4A4A58]">
            Ranked by EatRight nutrition score &amp; 4.5x wave batching consistency.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Switch leaderboard scope"
          className="inline-flex rounded-xl border border-line bg-canvas p-1"
        >
          {(["HOSTELS", "STUDENTS"] as const).map((tab) => {
            const active = scope === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setScope(tab)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${
                  active ? "bg-brand-charcoal text-white" : "text-[#4A4A58] hover:text-brand-charcoal"
                }`}
              >
                {tab === "HOSTELS" ? "Hostels" : "Students"}
              </button>
            );
          })}
        </div>
      </div>

      <ol className="mt-4 space-y-2.5">
        {rows.map((row) => (
          <li
            key={row.id}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
              row.isCurrentUserOrHostel
                ? "border-brand-orange bg-brand-orange-soft/60"
                : "border-line bg-canvas"
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold tabular-nums ${
                  row.rank === 1
                    ? "bg-brand-orange text-brand-charcoal"
                    : row.isCurrentUserOrHostel
                      ? "bg-brand-charcoal text-white"
                      : "bg-surface text-brand-charcoal border border-line"
                }`}
              >
                {row.rank}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold leading-snug text-brand-charcoal">{row.name}</p>
                <p className="text-xs leading-snug text-[#4A4A58]">{row.subtitle}</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 text-right tabular-nums">
              <span className="inline-flex items-center gap-1 rounded-lg bg-status-green-soft px-2 py-1 text-xs font-extrabold text-status-green">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {row.eatRightScore}
              </span>
              <div className="min-w-[64px]">
                <span className="block text-xs font-extrabold text-brand-charcoal">
                  {row.batchMultiplier.toFixed(1)}x
                </span>
                <span className="block text-[10px] font-semibold text-[#4A4A58]">
                  {formatInr(row.savingsInr)} saved
                </span>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
