"use client";

import React from "react";
import { CheckCheck, Eraser, QrCode, ShieldCheck } from "lucide-react";
import type { WaveParticipantOrder } from "@campus-pulse/contracts";
import type { SealToggleBody } from "@/lib/types";

interface EcoPouchSealChecklistProps {
  waveId: string;
  orders: WaveParticipantOrder[];
  cubbyAssignments: Record<string, string>;
  sealedOrderIds: string[];
  isBusy: boolean;
  onToggleSeal: (
    waveId: string,
    body: SealToggleBody
  ) => Promise<{ ok: boolean; error?: string }>;
}

export function EcoPouchSealChecklist({
  waveId,
  orders,
  cubbyAssignments,
  sealedOrderIds,
  isBusy,
  onToggleSeal,
}: EcoPouchSealChecklistProps) {
  const totalOrders = orders.length;
  const sealedCount = orders.filter((o) =>
    sealedOrderIds.includes(o.orderId)
  ).length;
  const allSealed = totalOrders > 0 && sealedCount === totalOrders;
  const progressPercent =
    totalOrders > 0 ? Math.round((sealedCount / totalOrders) * 100) : 0;
  const allOrderIds = orders.map((o) => o.orderId);

  return (
    <section
      aria-label="Eco-pouch tamper-seal checklist"
      className="rounded-2xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-orange-soft text-brand-orange-ink">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-brand-charcoal">
              Eco-Pouch Seal Checklist
            </h2>
            <p className="text-xs text-slate-600">
              Verify kraft eco-pouch, tamper-evident QR sticker, and insulated wave tote before dispatch.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBusy || totalOrders === 0 || allSealed}
            onClick={() =>
              void onToggleSeal(waveId, {
                orderIds: allOrderIds,
                sealed: true,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-charcoal px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-charcoal-soft disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4 text-brand-orange" aria-hidden="true" />
            <span>Seal All Pouches</span>
          </button>
          <button
            type="button"
            disabled={isBusy || sealedCount === 0}
            onClick={() =>
              void onToggleSeal(waveId, {
                orderIds: allOrderIds,
                sealed: false,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Seals</span>
          </button>
        </div>
      </div>

      {/* Live Progress Bar */}
      <div className="mt-4 rounded-xl border border-line bg-canvas p-3.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <label
            htmlFor={`seal-progress-${waveId}`}
            className="font-bold text-brand-charcoal"
          >
            <span className="font-mono tabular-nums">
              {sealedCount} / {totalOrders}
            </span>{" "}
            eco-pouches sealed
          </label>
          <span
            role="status"
            aria-live="polite"
            className={`font-mono font-bold tabular-nums ${
              allSealed ? "text-status-green" : "text-brand-orange-ink"
            }`}
          >
            {progressPercent}% {allSealed ? "· Ready for Dispatch" : ""}
          </span>
        </div>

        <progress
          id={`seal-progress-${waveId}`}
          max={Math.max(1, totalOrders)}
          value={sealedCount}
          className="mt-2 block h-2.5 w-full overflow-hidden rounded-full accent-brand-orange"
        />
      </div>

      {/* Per-Order Checkbox List */}
      <ul className="mt-4 space-y-2.5">
        {orders.map((order) => {
          const isSealed = sealedOrderIds.includes(order.orderId);
          const checkboxId = `seal-check-${waveId}-${order.orderId}`;
          const cubby =
            order.cubbyId ?? cubbyAssignments[order.orderId] ?? "Pending";
          const totalItems =
            order.items.reduce((s, i) => s + i.quantity, 0) +
            order.instamartItems.reduce((s, i) => s + i.quantity, 0);

          return (
            <li key={order.orderId}>
              <label
                htmlFor={checkboxId}
                className={`flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                  isSealed
                    ? "border-status-green/40 bg-status-green-soft/50"
                    : "border-line bg-surface hover:border-brand-orange/60 hover:bg-brand-orange-soft/30"
                }`}
              >
                <span className="flex items-center gap-3">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={isSealed}
                    disabled={isBusy}
                    onChange={(e) =>
                      void onToggleSeal(waveId, {
                        orderId: order.orderId,
                        sealed: e.target.checked,
                      })
                    }
                    className="h-6 w-6 shrink-0 cursor-pointer rounded border-2 border-slate-400 accent-brand-orange disabled:cursor-not-allowed"
                  />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-bold text-brand-charcoal">
                      <span className="font-mono">{order.orderId}</span>
                      <span>· {order.studentName}</span>
                      <span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                        Room {order.roomNumber}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-600">
                      <span className="font-mono font-semibold tabular-nums">
                        {totalItems}
                      </span>{" "}
                      {totalItems === 1 ? "item" : "items"} in eco-pouch · QR sticker &amp; insulated tote check
                    </span>
                  </span>
                </span>

                <span className="flex shrink-0 items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2 py-1 font-mono text-xs font-bold text-brand-charcoal tabular-nums">
                    <QrCode className="h-3.5 w-3.5 text-brand-orange-ink" aria-hidden="true" />
                    Cubby {cubby}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      isSealed
                        ? "bg-status-green text-white"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {isSealed ? "Sealed" : "Pending"}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
