"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Clock, Copy, PackageCheck, Users } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { formatInr, fromPaise, toPaise } from "@/lib/contracts";
import { usePulse } from "@/lib/pulse-store";

export function SquadSplitLedger() {
  const { squadSplit, toggleMemberUpiStatus } = usePulse();
  const { pushToast } = useToast();

  const paidPaise = squadSplit.members
    .filter((m) => m.upiStatus === "PAID")
    .reduce((acc, m) => acc + toPaise(m.shareInr), 0);
  const totalPaise = toPaise(squadSplit.totalAmountInr);
  const paidCount = squadSplit.members.filter((m) => m.upiStatus === "PAID").length;
  const settledPct = totalPaise > 0 ? Math.min(100, (paidPaise / totalPaise) * 100) : 0;

  const copyUpiNudge = async (name: string, shareInr: number) => {
    const text = `Hey ${name.replace(" (You)", "")}! Your Campus Pulse 11:30 PM wave share is ${formatInr(
      shareInr,
      { alwaysShowDecimals: true }
    )}. Tap UPI to settle before lock — ₹0 delivery!`;
    try {
      await navigator.clipboard.writeText(text);
      pushToast(`Copied UPI nudge for ${name.replace(" (You)", "")}.`, "info");
    } catch {
      pushToast("Ready to send nudge via WhatsApp or UPI.", "info");
    }
  };

  return (
    <section
      aria-label="Squad UPI split ledger"
      className="rounded-3xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          <h2 className="text-base font-extrabold text-brand-charcoal">
            Squad UPI split ledger
          </h2>
        </div>
        <span className="text-xs font-bold tabular-nums text-[#4A4A58]">
          {paidCount}/{squadSplit.members.length} paid
        </span>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-baseline justify-between text-xs tabular-nums">
          <span className="font-semibold text-[#4A4A58]">
            Settled {formatInr(fromPaise(paidPaise), { alwaysShowDecimals: true })}
          </span>
          <span className="font-extrabold text-brand-charcoal">
            Total {formatInr(squadSplit.totalAmountInr, { alwaysShowDecimals: true })}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Squad UPI payment progress"
          aria-valuenow={Math.round(settledPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 w-full overflow-hidden rounded-full bg-canvas"
        >
          <div
            className="h-full rounded-full bg-status-green transition-all duration-300"
            style={{ width: `${settledPct}%` }}
          />
        </div>
      </div>

      <ul className="mt-4 space-y-2.5">
        {squadSplit.members.map((member) => {
          const isPaid = member.upiStatus === "PAID";
          return (
            <li
              key={member.userId}
              className="rounded-2xl border border-line bg-canvas p-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-brand-charcoal">
                      {member.name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        isPaid
                          ? "bg-status-green-soft text-status-green"
                          : "bg-status-amber-soft text-status-amber"
                      }`}
                    >
                      {isPaid ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3 w-3" aria-hidden="true" />
                      )}
                      {member.upiStatus}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#4A4A58]">
                    {member.items.join(" + ")}
                  </p>
                </div>
                <span className="text-base font-extrabold tabular-nums text-brand-charcoal">
                  {formatInr(member.shareInr, { alwaysShowDecimals: true })}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void toggleMemberUpiStatus(member.userId).then((res) => {
                      pushToast(res.message, res.ok ? "success" : "warning");
                    });
                  }}
                  className={`inline-flex min-h-[36px] items-center justify-center rounded-xl px-3 text-xs font-extrabold transition-colors ${
                    isPaid
                      ? "border border-line bg-surface text-[#4A4A58] hover:text-brand-charcoal"
                      : "bg-brand-orange text-brand-charcoal hover:opacity-95"
                  }`}
                >
                  {isPaid ? "Reset to pending" : "Mark UPI paid"}
                </button>
                {!isPaid ? (
                  <button
                    type="button"
                    onClick={() => void copyUpiNudge(member.name, member.shareInr)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-brand-charcoal hover:border-[#B5B5C6]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy UPI nudge</span>
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <span className="text-xs font-bold text-brand-orange-ink">
          +{formatInr(squadSplit.dineCashEarned)} total squad DineCash
        </span>
        <Link
          href={`/pickup/${squadSplit.waveId}`}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-charcoal px-4 text-xs font-extrabold text-white hover:bg-brand-charcoal-soft"
        >
          <PackageCheck className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
          <span>Open pickup pass</span>
        </Link>
      </div>
    </section>
  );
}
