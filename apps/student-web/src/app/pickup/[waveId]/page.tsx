"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeftRight } from "lucide-react";
import { PickupPassTicket } from "@/components/pickup/PickupPassTicket";
import { RackBayMap } from "@/components/pickup/RackBayMap";
import { WAVE_DISPLAY_META } from "@/lib/fixtures";
import { usePulse } from "@/lib/pulse-store";

const SWITCHABLE_WAVES = [
  { waveId: "WAVE-HOSTEL-B-2330", label: "11:30 PM Wave (#4B)" },
  { waveId: "WAVE-HOSTEL-B-1300", label: "1:00 PM Dropped (#4B)" },
  { waveId: "WAVE-PG-NORTH-2230", label: "Fallback Eco demo" },
];

export default function PickupWavePage() {
  const params = useParams<{ waveId: string }>();
  const waveId = decodeURIComponent(params.waveId ?? "WAVE-HOSTEL-B-2330");
  const { getWaveById, sites, getCubbiesForRack } = usePulse();

  const wave = getWaveById(waveId);
  if (!wave) {
    return (
      <section className="mx-auto max-w-lg rounded-3xl border border-line bg-surface p-6 text-center shadow-card">
        <h1 className="text-xl font-extrabold text-brand-charcoal">Wave pass not found</h1>
        <p className="mt-2 text-sm text-[#4A4A58]">
          No thermal rack pass matches <code className="font-mono font-bold">{waveId}</code>. Choose an
          active campus wave below.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {SWITCHABLE_WAVES.map((w) => (
            <Link
              key={w.waveId}
              href={`/pickup/${w.waveId}`}
              className="inline-flex min-h-[40px] items-center rounded-xl bg-brand-orange px-4 text-xs font-extrabold text-brand-charcoal"
            >
              {w.label}
            </Link>
          ))}
        </div>
      </section>
    );
  }

  const site = sites.find((s) => s.siteId === wave.siteId);
  const rackId = WAVE_DISPLAY_META[wave.waveId]?.rackId ?? site?.gateRackId ?? "RACK-B1";
  const cubbies = getCubbiesForRack(rackId, wave.waveId);
  const userCubbyId = wave.cubbyAssignments["ORD-YOU"] ?? WAVE_DISPLAY_META[wave.waveId]?.userCubbyId ?? "4B";
  const targetCubby =
    cubbies.find((c) => c.cubbyId === userCubbyId) ??
    cubbies.find((c) => c.cubbyId === "4B") ??
    cubbies[0]!;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#4A4A58]">
          <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Switch wave pass:</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SWITCHABLE_WAVES.map((item) => {
            const active = item.waveId === wave.waveId;
            return (
              <Link
                key={item.waveId}
                href={`/pickup/${item.waveId}`}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[34px] items-center rounded-full border px-3 text-xs font-bold transition-colors ${
                  active
                    ? "border-brand-charcoal bg-brand-charcoal text-white"
                    : "border-line bg-surface text-[#3D3D4A] hover:border-[#B5B5C6]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start">
        <PickupPassTicket wave={wave} rackId={rackId} cubby={targetCubby} />
        {wave.status !== "FALLBACK_ECO" ? (
          <RackBayMap rackId={rackId} waveId={wave.waveId} cubbies={cubbies} targetCubby={targetCubby} />
        ) : null}
      </div>
    </div>
  );
}
