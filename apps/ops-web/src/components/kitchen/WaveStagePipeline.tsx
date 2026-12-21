"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Lock,
  PackageCheck,
  PlusCircle,
  ShieldAlert,
  Truck,
} from "lucide-react";
import { WAVE_RULES } from "@campus-pulse/contracts";
import type { OpsWaveDetail, TransitionWaveBody } from "@/lib/types";

interface WaveStagePipelineProps {
  activeWave: OpsWaveDetail;
  gateRackId: string;
  pickupWindowMinutes: number;
  isBusy: boolean;
  onTransition: (
    waveId: string,
    body: TransitionWaveBody
  ) => Promise<{ ok: boolean; error?: string }>;
  onSealAll: () => Promise<{ ok: boolean; error?: string }>;
}

const STAGES = [
  {
    key: "PREPARING",
    step: 1,
    title: "Preparing",
    subtitle: "Wave LOCKED · Kitchen KOT & eco-pouch sealing",
    icon: ChefHat,
  },
  {
    key: "DISPATCHED",
    step: 2,
    title: "Dispatched",
    subtitle: "Wave DISPATCHED · Rider single-corridor pickup",
    icon: Truck,
  },
  {
    key: "DROPPED_IN_RACK",
    step: 3,
    title: "Dropped in Rack",
    subtitle: "Wave RACK_DROPPED · Thermal cubbies locked for pickup",
    icon: PackageCheck,
  },
] as const;

export function WaveStagePipeline({
  activeWave,
  gateRackId,
  pickupWindowMinutes,
  isBusy,
  onTransition,
  onSealAll,
}: WaveStagePipelineProps) {
  const [sealWarning, setSealWarning] = useState<string | null>(null);

  const { wave, orders, sealedOrderIds } = activeWave;
  const status = wave.status;
  const totalOrders = orders.length;
  const sealedCount = orders.filter((o) =>
    sealedOrderIds.includes(o.orderId)
  ).length;
  const allSealed = totalOrders > 0 && sealedCount >= totalOrders;
  const assignedCubbies = Array.from(
    new Set([
      ...Object.values(wave.cubbyAssignments),
      ...orders
        .map((o) => o.cubbyId)
        .filter((c): c is string => typeof c === "string" && c.length > 0),
    ])
  ).sort();

  useEffect(() => {
    setSealWarning(null);
  }, [wave.waveId, status, sealedCount]);

  const currentStageIndex =
    status === "RACK_DROPPED"
      ? 2
      : status === "DISPATCHED"
        ? 1
        : status === "LOCKED"
          ? 0
          : -1;

  const handleDispatchClick = async () => {
    if (!allSealed && totalOrders > 0) {
      setSealWarning(
        `Eco-pouch seal guardrail: only ${sealedCount}/${totalOrders} pouches are sealed. Seal all pouches below before dispatching, or use Supervisor Override.`
      );
      return;
    }
    setSealWarning(null);
    await onTransition(wave.waveId, {
      action: "DISPATCH",
      riderId: "RIDER-CAMPUS-01",
      overrideSealCheck: false,
    });
  };

  const handleOverrideDispatch = async () => {
    setSealWarning(null);
    await onTransition(wave.waveId, {
      action: "DISPATCH",
      riderId: "RIDER-CAMPUS-01",
      overrideSealCheck: true,
    });
  };

  return (
    <section
      aria-label="Wave status progression"
      className="rounded-2xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-extrabold text-brand-charcoal">
            3-Stage Wave Progression
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Transitions update{" "}
            <span className="font-mono font-semibold text-brand-charcoal">
              WaveOrder.status
            </span>{" "}
            between{" "}
            <span className="font-mono">LOCKED</span>,{" "}
            <span className="font-mono">DISPATCHED</span>, and{" "}
            <span className="font-mono">RACK_DROPPED</span>.
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-1.5 font-mono text-xs font-bold text-brand-charcoal">
          Status: {status}
        </span>
      </div>

      {/* 3-Step Visual Pipeline */}
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const isCompleted = currentStageIndex > idx || (status === "RACK_DROPPED" && idx === 2);
          const isCurrent =
            (status === "LOCKED" && idx === 0) ||
            (status === "DISPATCHED" && idx === 1) ||
            (status === "RACK_DROPPED" && idx === 2);

          return (
            <li
              key={stage.key}
              aria-current={isCurrent ? "step" : undefined}
              className={`rounded-xl border p-3.5 transition ${
                isCompleted
                  ? "border-status-green/40 bg-status-green-soft/60"
                  : isCurrent
                    ? "border-brand-orange bg-brand-orange-soft/75 shadow-sm"
                    : "border-line bg-canvas/70 opacity-80"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-brand-charcoal">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-extrabold ${
                      isCompleted
                        ? "bg-status-green text-white"
                        : isCurrent
                          ? "bg-brand-orange text-brand-charcoal"
                          : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {isCompleted ? "✓" : stage.step}
                  </span>
                  {stage.title}
                </span>
                <Icon
                  className={`h-4 w-4 ${
                    isCompleted
                      ? "text-status-green"
                      : isCurrent
                        ? "text-brand-orange-ink"
                        : "text-slate-500"
                  }`}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-600">{stage.subtitle}</p>
            </li>
          );
        })}
      </ol>

      {/* Stage Action Area */}
      <div className="mt-4 rounded-xl border border-line bg-canvas p-4">
        {status === "OPEN" ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {totalOrders >= WAVE_RULES.minBatch ? (
              <>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-brand-charcoal">
                    Window ready for kitchen batching ({totalOrders} orders)
                  </p>
                  <p className="text-xs text-slate-600">
                    Minimum batch threshold ({WAVE_RULES.minBatch} orders) met. Lock this wave to assign thermal cubbies and begin KOT prep.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void onTransition(wave.waveId, {
                      action: "LOCK",
                      overrideSealCheck: false,
                    })
                  }
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isBusy ? "Locking wave..." : "Lock Wave for Kitchen Prep"}
                  </span>
                </button>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-status-amber">
                    Below minimum batch threshold ({totalOrders} / {WAVE_RULES.minBatch} orders)
                  </p>
                  <p className="text-xs text-slate-700">
                    Waves require at least{" "}
                    <span className="font-mono font-bold tabular-nums">
                      &gt;= {WAVE_RULES.minBatch}
                    </span>{" "}
                    clustered orders (`&lt; {WAVE_RULES.minBatch}` triggers solo fallback eco). Seed demo orders to unlock the 3.0x batch gate.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void onTransition(wave.waveId, {
                      action: "SEED_DEMO_ORDERS",
                      overrideSealCheck: false,
                    })
                  }
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-charcoal px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-charcoal-soft disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PlusCircle className="h-4 w-4 text-brand-orange" aria-hidden="true" />
                  <span>
                    {isBusy
                      ? "Adding demo orders..."
                      : "Add Demo Orders to Unlock 3.0x Gate"}
                  </span>
                </button>
              </>
            )}
          </div>
        ) : null}

        {status === "LOCKED" ? (
          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-bold text-brand-charcoal">
                  Stage 1: Kitchen Prep Active ({sealedCount}/{totalOrders} eco-pouches sealed)
                </p>
                <p className="text-xs text-slate-600">
                  Seal all {totalOrders} student eco-pouches in the checklist below, then dispatch to Rider{" "}
                  <span className="font-mono font-semibold">RIDER-CAMPUS-01</span>.
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleDispatchClick()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Truck className="h-4 w-4" aria-hidden="true" />
                <span>{isBusy ? "Dispatching..." : "Mark Dispatched"}</span>
              </button>
            </div>

            {sealWarning ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-xl border border-status-amber/40 bg-status-amber-soft p-3.5 text-xs text-status-amber sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-bold">All eco-pouches must be sealed before dispatch</p>
                    <p className="mt-0.5 text-brand-charcoal/85">{sealWarning}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setSealWarning(null);
                      void onSealAll();
                    }}
                    className="rounded-lg border border-brand-charcoal/20 bg-white px-3 py-1.5 font-bold text-brand-charcoal transition hover:bg-canvas disabled:opacity-50"
                  >
                    Seal All Pouches
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleOverrideDispatch()}
                    className="rounded-lg bg-brand-charcoal px-3 py-1.5 font-bold text-white transition hover:bg-brand-charcoal-soft disabled:opacity-50"
                  >
                    Supervisor Override &amp; Dispatch
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {status === "DISPATCHED" ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-bold text-brand-charcoal">
                Stage 2: Dispatched with Rider{" "}
                <span className="font-mono">
                  {activeWave.metadata.riderId ?? "RIDER-CAMPUS-01"}
                </span>
              </p>
              <p className="text-xs text-slate-600">
                En route to Thermal Rack{" "}
                <span className="font-mono font-semibold">{gateRackId}</span>. Confirm rack drop here or hand off to the Rider Rack-Drop console for QR + photo proof.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/rider"
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2.5 text-xs font-bold text-brand-charcoal transition hover:border-brand-orange-ink/50 hover:bg-brand-orange-soft/50"
              >
                <span>Hand off to Rider Rack-Drop</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void onTransition(wave.waveId, {
                    action: "RACK_DROP",
                    riderId: activeWave.metadata.riderId ?? "RIDER-CAMPUS-01",
                    overrideSealCheck: false,
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <PackageCheck className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isBusy ? "Confirming drop..." : "Confirm Dropped in Rack"}
                </span>
              </button>
            </div>
          </div>
        ) : null}

        {status === "RACK_DROPPED" ? (
          <div className="flex flex-col gap-3 rounded-xl border border-status-green/35 bg-status-green-soft/75 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-status-green"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-extrabold text-status-green">
                  Rack Drop Complete · {gateRackId}
                </p>
                <p className="mt-0.5 text-xs text-brand-charcoal">
                  Assigned cubbies{" "}
                  <span className="font-mono font-bold tabular-nums">
                    {assignedCubbies.length > 0
                      ? assignedCubbies.join(", ")
                      : "Pending"}
                  </span>{" "}
                  are sealed and ready.{" "}
                  <span className="font-mono font-bold tabular-nums">
                    {pickupWindowMinutes} min
                  </span>{" "}
                  student pickup window is active.
                </p>
              </div>
            </div>
            <Link
              href="/rider"
              className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-xl border border-status-green/40 bg-white px-3.5 py-2 text-xs font-bold text-status-green transition hover:bg-status-green-soft"
            >
              <span>View Rack Cubbies</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : null}

        {status === "FALLBACK_ECO" ? (
          <div className="flex items-start gap-2.5 text-xs text-slate-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-amber" aria-hidden="true" />
            <div>
              <p className="font-bold text-brand-charcoal">
                Routed to Solo Fallback Eco
              </p>
              <p className="mt-0.5">
                {activeWave.metadata.fallbackReason ??
                  "Batch constraints were not met before window close, so orders routed as standard solo eco."}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
