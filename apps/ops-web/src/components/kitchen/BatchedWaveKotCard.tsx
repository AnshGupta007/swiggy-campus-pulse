"use client";

import React from "react";
import {
  ChefHat,
  Clock,
  MapPin,
  Package,
  ReceiptText,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import {
  WAVE_PARTNER_RESTAURANTS,
  WAVE_RULES,
  type WavePartnerRestaurant,
} from "@campus-pulse/contracts";
import { aggregateWavePrepItems } from "@/lib/fixtures";
import type { OpsWaveDetail } from "@/lib/types";

interface BatchedWaveKotCardProps {
  activeWave: OpsWaveDetail;
  siteName: string;
  gateRackId: string;
  restaurants: WavePartnerRestaurant[];
}

export function BatchedWaveKotCard({
  activeWave,
  siteName,
  gateRackId,
  restaurants,
}: BatchedWaveKotCardProps) {
  const { wave, orders, metadata, clusterAnalysis, sealedOrderIds } =
    activeWave;

  const effectiveRestaurants =
    restaurants.length > 0 ? restaurants : WAVE_PARTNER_RESTAURANTS;

  const aggregatedItems = aggregateWavePrepItems(orders, effectiveRestaurants);
  const clusterDistanceKm =
    clusterAnalysis.winningCluster?.pairwiseDistanceKm ??
    metadata.clusterDistanceKm;
  const maxPrepMinutes = aggregatedItems.reduce(
    (max, item) => Math.max(max, item.prepTimeMinutes),
    0
  );
  const totalUnitCount = aggregatedItems.reduce(
    (sum, item) => sum + item.totalQuantity,
    0
  );

  const assignedCubbies = Array.from(
    new Set([
      ...Object.values(wave.cubbyAssignments),
      ...orders
        .map((o) => o.cubbyId)
        .filter((c): c is string => typeof c === "string" && c.length > 0),
    ])
  ).sort();

  const captionId = `manifest-caption-${wave.waveId}`;

  return (
    <article
      aria-label={`Consolidated Batched Wave KOT ${wave.waveId}`}
      className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card"
    >
      {/* Consolidated KOT Charcoal Header */}
      <div className="on-dark border-b border-white/10 bg-brand-charcoal px-5 py-4 text-white">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-orange text-brand-charcoal shadow-sm">
              <ReceiptText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight text-white">
                  Batched Wave KOT ·{" "}
                  <span className="font-mono text-brand-orange">
                    {wave.waveId}
                  </span>
                </h2>
                <span className="rounded-full bg-brand-orange px-2.5 py-0.5 text-xs font-extrabold text-brand-charcoal tabular-nums">
                  {orders.length} {orders.length === 1 ? "order" : "orders"} batched • 1 ticket
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Single consolidated kitchen ticket for {siteName} ({wave.siteId}) replacing {orders.length} individual KOTs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-brand-charcoal-soft px-2.5 py-1.5 font-mono font-semibold text-white tabular-nums">
              <Clock className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
              {wave.windowTime} IST
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-brand-charcoal-soft px-2.5 py-1.5 font-mono font-semibold text-white">
              <MapPin className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
              {gateRackId}
            </span>
          </div>
        </div>

        {/* Batch Metadata Strip */}
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-slate-400">Kitchen Cluster</dt>
            <dd className="mt-0.5 font-mono font-bold text-white tabular-nums">
              {clusterDistanceKm !== null
                ? `${clusterDistanceKm.toFixed(2)} km <= ${WAVE_RULES.maxKitchenDistanceKm.toFixed(1)} km`
                : `<= ${WAVE_RULES.maxKitchenDistanceKm.toFixed(1)} km`}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Assigned Cubbies</dt>
            <dd className="mt-0.5 font-mono font-bold text-brand-orange tabular-nums">
              {assignedCubbies.length > 0
                ? assignedCubbies.join(", ")
                : "Assigned on lock"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Total Units to Prep</dt>
            <dd className="mt-0.5 font-mono font-bold text-white tabular-nums">
              {totalUnitCount} {totalUnitCount === 1 ? "unit" : "units"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Est. Max Prep Time</dt>
            <dd className="mt-0.5 font-mono font-bold text-white tabular-nums">
              {maxPrepMinutes} min
            </dd>
          </div>
        </dl>
      </div>

      {/* Section 1: Aggregated Kitchen Prep Summary */}
      <div className="border-b border-line p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ChefHat className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-brand-charcoal">
              Aggregated Kitchen Prep Summary
            </h3>
          </div>
          <span className="text-xs font-medium text-slate-600">
            Identical items summed across all {orders.length} student orders
          </span>
        </div>

        <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {aggregatedItems.map((item) => (
            <li
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas/80 px-3.5 py-3"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-9 min-w-[2.5rem] shrink-0 items-center justify-center rounded-lg bg-brand-orange-soft px-2 font-mono text-sm font-extrabold text-brand-orange-ink tabular-nums">
                  {item.totalQuantity}x
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-brand-charcoal">
                    {item.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-semibold text-slate-700">
                      {item.restaurantName}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold ${
                        item.isVeg
                          ? "bg-status-green-soft text-status-green"
                          : "bg-status-red-soft text-status-red"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          item.isVeg ? "bg-status-green" : "bg-status-red"
                        }`}
                        aria-hidden="true"
                      />
                      {item.isVeg ? "Veg" : "Non-Veg"}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono font-bold ${
                        item.kind === "INSTAMART"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-slate-200 text-slate-800"
                      }`}
                    >
                      {item.kind === "INSTAMART" ? (
                        <ShoppingBag className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Package className="h-3 w-3" aria-hidden="true" />
                      )}
                      {item.kind}
                    </span>
                  </div>
                </div>
              </div>

              <span className="shrink-0 rounded-lg border border-line bg-white px-2.5 py-1 font-mono text-xs font-bold text-brand-charcoal tabular-nums">
                {item.prepTimeMinutes}m prep
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Section 2: Per-Order Student Manifest Table */}
      <div className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-brand-charcoal">
              Per-Order Student Manifest
            </h3>
          </div>
          <span className="text-xs text-slate-600">
            1 eco-pouch per student order mapped to thermal rack cubby
          </span>
        </div>

        <div
          role="region"
          tabIndex={0}
          aria-labelledby={captionId}
          className="overflow-x-auto rounded-xl border border-line"
        >
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <caption id={captionId} className="sr-only">
              Per-order student manifest for wave {wave.waveId} listing order ID, student name, room number, assigned thermal cubby, item summary, and dietary or eco-pouch seal status
            </caption>
            <thead className="bg-canvas text-[11px] font-bold text-slate-600">
              <tr className="border-b border-line">
                <th scope="col" className="px-3.5 py-2.5">
                  Order ID
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Student
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Room
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Cubby
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Item Summary
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Dietary / Seal Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-surface">
              {orders.map((order) => {
                const cubby =
                  order.cubbyId ??
                  wave.cubbyAssignments[order.orderId] ??
                  "Pending";
                const isSealed = sealedOrderIds.includes(order.orderId);
                const rest = effectiveRestaurants.find(
                  (r) => r.restaurantId === order.restaurantId
                );
                const allVeg = order.items.every((item) => {
                  const m = rest?.menu.find((x) => x.itemId === item.itemId);
                  return m?.isVeg ?? true;
                });
                const foodSummary = order.items
                  .map((i) => `${i.quantity}x ${i.name}`)
                  .join(", ");
                const instamartSummary = order.instamartItems
                  .map((i) => `${i.quantity}x ${i.name} (Instamart)`)
                  .join(", ");
                const fullSummary = [foodSummary, instamartSummary]
                  .filter(Boolean)
                  .join(" + ");

                return (
                  <tr key={order.orderId} className="hover:bg-canvas/50">
                    <td className="whitespace-nowrap px-3.5 py-3 font-mono font-bold text-brand-charcoal tabular-nums">
                      {order.orderId}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 font-semibold text-brand-charcoal">
                      {order.studentName}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 font-mono font-semibold text-slate-700 tabular-nums">
                      {order.roomNumber}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3">
                      <span className="inline-flex rounded-md border border-brand-orange/40 bg-brand-orange-soft px-2 py-0.5 font-mono font-extrabold text-brand-orange-ink tabular-nums">
                        {cubby}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-slate-700">
                      {fullSummary}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                            allVeg
                              ? "bg-status-green-soft text-status-green"
                              : "bg-status-red-soft text-status-red"
                          }`}
                        >
                          {allVeg ? "Veg" : "Non-Veg"}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                            isSealed
                              ? "bg-status-green text-white"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {isSealed ? "Pouch Sealed" : "Unsealed"}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  );
}
