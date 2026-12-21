"use client";

import React from "react";
import {
  AlertCircle,
  ChefHat,
  Inbox,
  MapPin,
  PlusCircle,
  RefreshCw,
} from "lucide-react";
import {
  CAMPUS_SITES,
  WAVE_PARTNER_RESTAURANTS,
  WAVE_RULES,
} from "@campus-pulse/contracts";
import { useOps } from "@/components/ops/OpsProvider";
import { WaveSelectorStrip } from "./WaveSelectorStrip";
import { WaveStagePipeline } from "./WaveStagePipeline";
import { BatchedWaveKotCard } from "./BatchedWaveKotCard";
import { EcoPouchSealChecklist } from "./EcoPouchSealChecklist";

export function KitchenKotConsole() {
  const {
    data,
    loading,
    error,
    selectedSiteId,
    setSelectedSiteId,
    setSelectedWaveId,
    siteWaves,
    activeWave,
    busyWaveId,
    refreshBootstrap,
    transitionWave,
    toggleSeal,
  } = useOps();

  if (loading && !data) {
    return (
      <section
        aria-label="Loading Partner Kitchen KOT"
        className="rounded-2xl border border-line bg-surface p-8 text-center shadow-card"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-orange-soft text-brand-orange-ink">
          <RefreshCw className="h-6 w-6 animate-spin" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-brand-charcoal">
          Partner Kitchen KOT
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Syncing consolidated wave tickets and eco-pouch seal status...
        </p>
      </section>
    );
  }

  if (error && !data) {
    return (
      <section
        role="alert"
        className="rounded-2xl border border-status-red/30 bg-surface p-8 text-center shadow-card"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-status-red-soft text-status-red">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-brand-charcoal">
          Unable to load Kitchen KOT Console
        </h1>
        <p className="mt-1 text-sm text-slate-600">{error}</p>
        <button
          type="button"
          onClick={() => void refreshBootstrap(selectedSiteId)}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-brand-charcoal shadow-sm transition hover:brightness-95"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Retry Sync</span>
        </button>
      </section>
    );
  }

  const sites = data?.sites && data.sites.length > 0 ? data.sites : CAMPUS_SITES;
  const currentSite =
    sites.find((s) => s.siteId === selectedSiteId) ?? sites[0];
  const siteName = currentSite?.name ?? "Hostel Block B Main Gate";
  const gateRackId = currentSite?.gateRackId ?? "RACK-B-01";
  const restaurants =
    data?.restaurants && data.restaurants.length > 0
      ? data.restaurants
      : WAVE_PARTNER_RESTAURANTS;
  const pickupWindowMinutes =
    data?.racks[gateRackId]?.pickupWindowMinutes ??
    WAVE_RULES.rackPickupWindowMinutes;

  const isBusy =
    activeWave !== null && busyWaveId === activeWave.wave.waveId;
  const totalOrders = activeWave ? activeWave.orders.length : 0;
  const sealedCount = activeWave
    ? activeWave.orders.filter((o) =>
        activeWave.sealedOrderIds.includes(o.orderId)
      ).length
    : 0;

  return (
    <div className="space-y-5">
      {/* Page Title & Operational Summary */}
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-orange text-brand-charcoal shadow-sm">
              <ChefHat className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-brand-charcoal sm:text-2xl">
                Partner Kitchen Batched KOT
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Consolidates{" "}
                <span className="font-mono font-bold text-brand-charcoal tabular-nums">
                  {totalOrders > 0 ? `${totalOrders} student orders` : "wave orders"}
                </span>{" "}
                for{" "}
                <span className="font-semibold text-brand-charcoal">
                  {siteName}
                </span>{" "}
                into 1 batched ticket with eco-pouch tamper seals and 3-stage dispatch tracking.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs">
              <span className="block text-slate-500">Target Rack</span>
              <span className="font-mono font-extrabold text-brand-charcoal">
                {gateRackId}
              </span>
            </div>
            <div className="rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs">
              <span className="block text-slate-500">Eco-Pouches Sealed</span>
              <span className="font-mono font-extrabold text-brand-orange-ink tabular-nums">
                {sealedCount} / {totalOrders}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Wave Selector Strip */}
      <WaveSelectorStrip
        sites={sites}
        selectedSiteId={selectedSiteId}
        onSelectSite={setSelectedSiteId}
        siteWaves={siteWaves}
        activeWaveId={activeWave?.wave.waveId ?? null}
        onSelectWave={(waveId) => setSelectedWaveId(waveId)}
      />

      {/* Empty State vs Active Consolidated Batched KOT */}
      {activeWave === null || activeWave.orders.length === 0 ? (
        <section
          aria-label="Empty wave operational state"
          className="rounded-2xl border border-dashed border-slate-300 bg-surface p-8 text-center shadow-card"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-orange-soft text-brand-orange-ink">
            <Inbox className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-extrabold text-brand-charcoal">
            {activeWave === null
              ? `No active wave selected for ${siteName}`
              : `${activeWave.wave.waveId} has 0 student orders`}
          </h2>
          <p className="mx-auto mt-1.5 max-w-xl text-sm text-slate-600">
            {activeWave === null
              ? "Select another campus gate site or refresh Port 4001 telemetry to inspect active batched waves."
              : `No student orders have joined the ${activeWave.wave.windowTime} IST window yet. Waves require at least ${WAVE_RULES.minBatch} clustered orders before locking for kitchen prep.`}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {activeWave !== null && activeWave.wave.status === "OPEN" ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void transitionWave(activeWave.wave.waveId, {
                    action: "SEED_DEMO_ORDERS",
                    overrideSealCheck: false,
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-brand-charcoal px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-charcoal-soft disabled:cursor-not-allowed disabled:opacity-50"
              >
                <PlusCircle className="h-4 w-4 text-brand-orange" aria-hidden="true" />
                <span>
                  {isBusy
                    ? "Adding demo orders..."
                    : "Add Demo Orders to Unlock 3.0x Gate"}
                </span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setSelectedSiteId("SITE-HOSTEL-B")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-brand-charcoal shadow-sm transition hover:brightness-95"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>Switch to Hostel Block B (4-Order Batch)</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedSiteId("SITE-HOSTEL-A")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm font-bold text-brand-charcoal transition hover:border-brand-orange-ink/50 hover:bg-brand-orange-soft/50"
            >
              <MapPin className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
              <span>Switch to Hostel Block A (5-Order Batch)</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Interactive 3-Stage Wave Progression */}
          <WaveStagePipeline
            activeWave={activeWave}
            gateRackId={gateRackId}
            pickupWindowMinutes={pickupWindowMinutes}
            isBusy={isBusy}
            onTransition={transitionWave}
            onSealAll={() =>
              toggleSeal(activeWave.wave.waveId, {
                orderIds: activeWave.orders.map((o) => o.orderId),
                sealed: true,
              })
            }
          />

          {/* Single Consolidated Batched Wave KOT Card */}
          <BatchedWaveKotCard
            activeWave={activeWave}
            siteName={siteName}
            gateRackId={gateRackId}
            restaurants={restaurants}
          />

          {/* Interactive Eco-Pouch Seal Checklist */}
          <EcoPouchSealChecklist
            waveId={activeWave.wave.waveId}
            orders={activeWave.orders}
            cubbyAssignments={activeWave.wave.cubbyAssignments}
            sealedOrderIds={activeWave.sealedOrderIds}
            isBusy={isBusy}
            onToggleSeal={toggleSeal}
          />
        </>
      )}
    </div>
  );
}
