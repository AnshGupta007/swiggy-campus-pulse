"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, LockOpen, ShieldCheck } from "lucide-react";
import type { RackCubby } from "@/lib/contracts";
import { AccessibleSwitch } from "@/components/AccessibleSwitch";
import { usePulse } from "@/lib/pulse-store";

export function RackBayMap({
  rackId,
  waveId,
  cubbies,
  targetCubby,
}: {
  rackId: string;
  waveId: string;
  cubbies: RackCubby[];
  targetCubby: RackCubby;
}) {
  const { setSealTampered } = usePulse();

  return (
    <div className="space-y-5">
      {/* Bag Seal Photo Proof Card */}
      <section
        aria-label="Bag seal photo proof"
        className="overflow-hidden rounded-3xl border border-line bg-surface shadow-card"
      >
        <div className="relative aspect-[4/3] w-full bg-brand-charcoal">
          <img
            src={targetCubby.dropPhotoUrl ?? "/images/seal-proof-4b.jpg"}
            alt={`Tamper-evident orange seal photo proof inside cubby ${targetCubby.cubbyId}`}
            className="h-full w-full object-cover"
          />
          <span
            className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold shadow ${
              targetCubby.tamperSealVerified
                ? "bg-brand-charcoal/90 text-white"
                : "bg-status-red text-white"
            }`}
          >
            {targetCubby.tamperSealVerified ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5 text-[#4CE09B]" aria-hidden="true" />
                Seal verified · Cubby #{targetCubby.cubbyId}
              </>
            ) : (
              <>
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Seal mismatch flagged
              </>
            )}
          </span>
        </div>

        <div className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-brand-charcoal">
                Bag seal photo proof
              </h2>
              <p className="text-xs text-[#4A4A58]">
                Dropped {targetCubby.droppedAtLabel ?? "11:28 PM"} · Rider verified intact orange strip
              </p>
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-line bg-canvas px-3 py-2 text-xs">
            <span className="block text-[10px] font-bold text-[#4A4A58]">HMAC seal token</span>
            <code className="mt-0.5 block break-all font-mono text-xs font-bold text-brand-charcoal">
              {targetCubby.sealToken ?? `SEAL-${rackId}-${targetCubby.cubbyId}`}
            </code>
          </div>

          <div className="mt-3 rounded-xl border border-line bg-surface px-3 py-1.5">
            <AccessibleSwitch
              id="simulate-tamper-switch"
              checked={!targetCubby.tamperSealVerified}
              onChange={(tampered) =>
                setSealTampered(rackId, waveId, targetCubby.cubbyId, tampered)
              }
              label="Simulate tampered seal alert"
              description="Tests safety lock before cubby release"
              tone="charcoal"
            />
          </div>
        </div>
      </section>

      {/* 24-Cubby Thermal Rack Bay Mini-Map */}
      <section
        aria-label="Thermal drop rack cubby grid"
        className="rounded-3xl border border-line bg-surface p-5 shadow-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-brand-charcoal">
              Thermal locker {rackId} bay map
            </h2>
            <p className="text-xs text-[#4A4A58]">
              Passive insulated thermal lockers — locate #{targetCubby.cubbyId} in row {targetCubby.row}.
            </p>
          </div>
        </div>

        <div
          role="region"
          aria-label={`Grid of ${cubbies.length} thermal cubbies`}
          className="mt-4 grid grid-cols-4 gap-2"
        >
          {cubbies.map((c) => {
            const isYours = c.cubbyId === targetCubby.cubbyId;
            const style = isYours
              ? c.status === "UNLOCKED"
                ? "border-status-green bg-status-green-soft text-status-green ring-2 ring-status-green/40"
                : "border-brand-charcoal bg-brand-orange text-brand-charcoal ring-2 ring-brand-charcoal/20"
              : c.status === "DROPPED" || c.status === "ASSIGNED"
                ? "border-[#C6C6D4] bg-brand-charcoal/10 text-brand-charcoal"
                : "border-line bg-canvas text-[#666678]";
            return (
              <div
                key={c.cubbyId}
                aria-label={`Cubby ${c.cubbyId}: ${isYours ? "Your order, " : ""}${c.status.toLowerCase()}`}
                className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center transition-colors ${style}`}
              >
                <span className="text-xs font-extrabold tabular-nums">#{c.cubbyId}</span>
                <span className="text-[10px] font-semibold">
                  {isYours ? (c.status === "UNLOCKED" ? "Opened" : "Yours") : c.status === "AVAILABLE" ? "Open" : "Busy"}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-3 text-[11px] font-semibold text-[#4A4A58]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-brand-orange border border-brand-charcoal" aria-hidden="true" />
            Your cubby (#{targetCubby.cubbyId})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-brand-charcoal" aria-hidden="true" />
            Occupied
          </span>
          <span className="inline-flex items-center gap-1.5">
            <LockOpen className="h-3.5 w-3.5 text-status-green" aria-hidden="true" />
            Unlocked
          </span>
        </div>
      </section>
    </div>
  );
}
