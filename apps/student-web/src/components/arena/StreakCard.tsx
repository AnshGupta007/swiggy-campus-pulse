"use client";

import React from "react";
import Link from "next/link";
import { Flame, ShieldCheck, Sparkles, Trophy } from "lucide-react";
import { formatInr } from "@/lib/contracts";
import { usePulse } from "@/lib/pulse-store";

export function StreakCard() {
  const { waveStreak, dineCashBalanceInr, selectedSite } = usePulse();
  const nextMilestone = Math.ceil((waveStreak + 1) / 5) * 5;
  const remaining = Math.max(1, nextMilestone - waveStreak);
  const pipTotal = 10;
  const filledPips = Math.min(pipTotal, waveStreak % pipTotal === 0 && waveStreak > 0 ? pipTotal : waveStreak % pipTotal);

  return (
    <section
      aria-label="Hostel wave streak"
      className="on-dark relative overflow-hidden rounded-3xl bg-brand-charcoal p-5 text-white shadow-card sm:p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none -right-12 -top-12 absolute h-40 w-40 rounded-full border-[18px] border-brand-orange/20"
      />

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white">
          <Trophy className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
          <span>{selectedSite.name}</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-orange px-3 py-1 text-xs font-extrabold tabular-nums text-brand-charcoal">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {formatInr(dineCashBalanceInr)} DineCash
        </span>
      </div>

      <div className="relative mt-4 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-white/75">Active hostel wave streak</p>
          <h1 className="mt-1 flex items-center gap-2 text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
            <Flame className="h-8 w-8 text-brand-orange" aria-hidden="true" />
            <span>{waveStreak} waves</span>
          </h1>
          <p className="mt-1.5 text-xs text-white/85">
            Join {remaining} more wave{remaining > 1 ? "s" : ""} to unlock a +₹25 DineCash milestone bonus.
          </p>
        </div>
      </div>

      {/* Pip Rail */}
      <div className="relative mt-4 flex gap-1.5" aria-label={`Streak progress ${filledPips} of ${pipTotal}`}>
        {Array.from({ length: pipTotal }).map((_, idx) => {
          const filled = idx < filledPips;
          return (
            <span
              key={idx}
              aria-hidden="true"
              className={`h-2.5 flex-1 rounded-full transition-colors ${
                filled ? "bg-brand-orange" : "bg-white/15"
              }`}
            />
          );
        })}
      </div>

      <div className="relative mt-5 flex flex-wrap gap-2.5">
        <Link
          href="/"
          className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-brand-orange px-4 text-xs font-extrabold text-brand-charcoal"
        >
          Keep streak alive
        </Link>
        <span className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-xs font-semibold text-white">
          <ShieldCheck className="h-4 w-4 text-[#4CE09B]" aria-hidden="true" />
          EatRight score: 88
        </span>
      </div>
    </section>
  );
}
