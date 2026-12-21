"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Package,
  PackageCheck,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Truck,
  Upload,
} from "lucide-react";
import {
  WAVE_RULES,
  generateRackCubbyIds,
  haversineDistanceKm,
  round2,
  type CubbyStatus,
  type RackCubbyRecord,
  type WaveStatus,
} from "@campus-pulse/contracts";
import { useOps } from "@/components/ops/OpsProvider";
import { QrCodeSvg } from "@/components/ops/QrCodeSvg";
import { RiderEarningsCard } from "./RiderEarningsCard";
import type { OpsRackOverview, OpsWaveDetail } from "@/lib/types";

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function getWaveStatusBadge(status: WaveStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case "DISPATCHED":
      return {
        label: "DISPATCHED · READY FOR RACK DROP",
        classes: "border-brand-orange/40 bg-brand-orange-soft text-brand-orange-ink",
      };
    case "RACK_DROPPED":
      return {
        label: "RACK_DROPPED · COMPLETE",
        classes: "border-status-green/35 bg-status-green-soft text-status-green",
      };
    case "LOCKED":
      return {
        label: "LOCKED · KITCHEN PREP",
        classes: "border-status-amber/35 bg-status-amber-soft text-status-amber",
      };
    case "OPEN":
      return {
        label: "OPEN · COLLECTING ORDERS",
        classes: "border-slate-300 bg-slate-100 text-slate-700",
      };
    case "FALLBACK_ECO":
      return {
        label: "FALLBACK_ECO · SOLO ROUTE",
        classes: "border-status-red/30 bg-status-red-soft text-status-red",
      };
  }
}

function getCubbyStyle(
  status: CubbyStatus,
  isWaveCubby: boolean,
  isSelected: boolean
): string {
  const ring = isSelected ? "ring-2 ring-brand-charcoal ring-offset-1" : "";
  if (isWaveCubby && status === "DROPPED") {
    return `border-status-green bg-status-green-soft text-status-green ${ring}`;
  }
  if (isWaveCubby && status === "ASSIGNED") {
    return `border-brand-orange bg-brand-orange-soft text-brand-orange-ink ${ring}`;
  }
  switch (status) {
    case "AVAILABLE":
      return `border-line bg-canvas text-slate-600 hover:border-slate-300 ${ring}`;
    case "ASSIGNED":
      return `border-amber-300 bg-amber-50 text-status-amber ${ring}`;
    case "DROPPED":
      return `border-emerald-300 bg-emerald-50 text-status-green ${ring}`;
    case "UNLOCKED":
      return `border-sky-300 bg-sky-50 text-sky-800 ${ring}`;
    case "EXPIRED":
      return `border-status-red/40 bg-status-red-soft text-status-red ${ring}`;
    default:
      return `border-line bg-canvas text-slate-600 ${ring}`;
  }
}

function formatClusterInfo(
  wave: OpsWaveDetail,
  restaurants: NonNullable<ReturnType<typeof useOps>["data"]>["restaurants"]
): {
  names: string[];
  distanceKm: number;
} {
  const winning = wave.clusterAnalysis.winningCluster;
  if (winning && winning.restaurantNames.length > 0) {
    return {
      names: winning.restaurantNames,
      distanceKm: winning.pairwiseDistanceKm,
    };
  }

  const uniqueIds = Array.from(new Set(wave.orders.map((o) => o.restaurantId)));
  const matched = uniqueIds
    .map((id) => restaurants.find((r) => r.restaurantId === id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));

  let distanceKm = wave.metadata.clusterDistanceKm ?? 0.38;
  if (matched.length >= 2 && matched[0] && matched[1]) {
    distanceKm = round2(haversineDistanceKm(matched[0].geo, matched[1].geo));
  } else if (matched.length === 1) {
    distanceKm = 0;
  }

  return {
    names:
      matched.length > 0
        ? matched.map((r) => r.name)
        : uniqueIds.length > 0
          ? uniqueIds
          : ["Cluster Pending"],
    distanceKm,
  };
}

function getRackCubbies(
  rack: OpsRackOverview | undefined,
  rackId: string,
  totalCubbies = 24
): RackCubbyRecord[] {
  if (rack && rack.cubbies.length > 0) {
    return rack.cubbies;
  }
  return generateRackCubbyIds(totalCubbies, 4).map((cubbyId) => ({
    rackId,
    cubbyId,
    status: "AVAILABLE",
    waveId: null,
    orderId: null,
    studentId: null,
    qrSealToken: null,
    qrUnlockPayload: null,
    otp: null,
    riderId: null,
    dropPhotoUrl: null,
    tamperSealVerified: false,
    assignedAt: null,
    droppedAt: null,
    pickupDeadlineAt: null,
    unlockedAt: null,
  }));
}

export function RiderRackDropView() {
  const {
    data,
    loading,
    error,
    selectedSiteId,
    siteWaves,
    activeWave,
    setSelectedWaveId,
    busyWaveId,
    refreshBootstrap,
    transitionWave,
    verifyRiderQr,
    uploadRiderProof,
  } = useOps();

  const [pickedByWave, setPickedByWave] = useState<
    Record<string, { sessionKey: string; ids: string[] }>
  >({});
  const [qrInputByWave, setQrInputByWave] = useState<Record<string, string>>({});
  const [qrError, setQrError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState<boolean>(false);
  const [selectedCubbyId, setSelectedCubbyId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const qrInputRef = useRef<HTMLInputElement | null>(null);

  const activeSite = useMemo(() => {
    if (!data) return null;
    return (
      data.sites.find((s) => s.siteId === selectedSiteId) ??
      data.sites[0] ??
      null
    );
  }, [data, selectedSiteId]);

  const gateRackId = activeSite?.gateRackId ?? "RACK-B-01";
  const rackOverview = data?.racks[gateRackId];
  const cubbies = useMemo(
    () => getRackCubbies(rackOverview, gateRackId, activeSite?.totalCubbies ?? 24),
    [rackOverview, gateRackId, activeSite?.totalCubbies]
  );

  if (loading && !data) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Loading rider console">
        <div className="h-52 animate-pulse rounded-2xl bg-brand-charcoal/15" />
        <div className="h-24 animate-pulse rounded-2xl bg-white shadow-card" />
        <div className="h-80 animate-pulse rounded-2xl bg-white shadow-card" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-status-red/30 bg-status-red-soft p-6 text-status-red shadow-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-extrabold">
              Unable to load Rider Rack-Drop Console
            </h1>
            <p className="mt-1 text-sm">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void refreshBootstrap(selectedSiteId)}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-charcoal px-4 py-2.5 text-xs font-bold text-white transition hover:bg-brand-charcoal-soft"
          >
            <RefreshCw className="h-4 w-4 text-brand-orange" aria-hidden="true" />
            Retry Sync
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const waveId = activeWave?.wave.waveId ?? "";
  const isBusy = Boolean(waveId && busyWaveId === waveId);
  const waveOrders = activeWave?.orders ?? [];
  const sessionKey = activeWave
    ? `${activeWave.metadata.dispatchedAt ?? "pending"}:${activeWave.wave.status}`
    : "none";

  const pickedOrderIds = (() => {
    if (!activeWave) return [];
    const localEntry = pickedByWave[activeWave.wave.waveId];
    if (localEntry && localEntry.sessionKey === sessionKey) {
      return localEntry.ids;
    }
    return activeWave.pickedBagOrderIds;
  })();

  const pickedSet = new Set(pickedOrderIds);
  const allBagsPicked =
    waveOrders.length > 0 && waveOrders.every((o) => pickedSet.has(o.orderId));

  const qrVerified = Boolean(
    activeWave && activeWave.qrVerifiedRackId === gateRackId
  );
  const hasProofPhoto = Boolean(
    activeWave?.dropProofPreviewUrl && activeWave?.remoteDropPhotoUrl
  );

  const step1Done = allBagsPicked;
  const step2Done = qrVerified;
  const step3Done =
    activeWave?.wave.status === "RACK_DROPPED" ||
    (step1Done && step2Done && hasProofPhoto);

  const assignedCubbyIds = new Set<string>(
    waveOrders
      .map((o) => o.cubbyId ?? activeWave?.wave.cubbyAssignments[o.orderId])
      .filter((id): id is string => Boolean(id))
  );

  const currentQrInput = waveId ? (qrInputByWave[waveId] ?? "") : "";

  const setPickedForActiveWave = (nextIds: string[]) => {
    if (!activeWave) return;
    setPickedByWave((prev) => ({
      ...prev,
      [activeWave.wave.waveId]: { sessionKey, ids: nextIds },
    }));
  };

  const handleToggleBag = (orderId: string) => {
    const next = new Set(pickedOrderIds);
    if (next.has(orderId)) next.delete(orderId);
    else next.add(orderId);
    setPickedForActiveWave(Array.from(next));
  };

  const handleConfirmAllPicked = () => {
    setPickedForActiveWave(waveOrders.map((o) => o.orderId));
  };

  const handleQrVerify = async (codeOverride?: string) => {
    if (!activeWave) return;
    const candidate = (codeOverride ?? currentQrInput).trim();
    if (!candidate) {
      setQrError(
        `Enter or scan Gate Thermal Rack QR code (expected: ${gateRackId}).`
      );
      qrInputRef.current?.focus();
      return;
    }

    setQrError(null);
    const result = await verifyRiderQr({
      waveId: activeWave.wave.waveId,
      expectedRackId: gateRackId,
      scannedCode: candidate,
      pickedOrderIds,
    });

    if (!result.ok) {
      setQrError(
        result.error ?? `Gate QR verification failed for rack ${gateRackId}.`
      );
      qrInputRef.current?.focus();
      return;
    }

    setQrInputByWave((prev) => ({
      ...prev,
      [activeWave.wave.waveId]: gateRackId,
    }));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeWave) return;

    setUploadError(null);
    const mime = file.type.toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
      setUploadError(
        `Unsupported file type '${file.type || "unknown"}'. Please upload JPEG, PNG, or WebP.`
      );
      e.target.value = "";
      return;
    }

    if (file.size === 0) {
      setUploadError("Uploaded image file is empty (0 bytes). Choose a valid photo.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_PROOF_BYTES) {
      setUploadError(
        `Image exceeds 5 MB limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`
      );
      e.target.value = "";
      return;
    }

    setUploadingProof(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("waveId", activeWave.wave.waveId);
      const res = await uploadRiderProof(formData);
      if (!res.ok) {
        setUploadError(res.error ?? "Failed to verify tamper-seal image.");
      }
    } finally {
      setUploadingProof(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleMockCameraCapture = async () => {
    if (!activeWave) return;
    setUploadError(null);
    setUploadingProof(true);
    try {
      const firstCubby = Array.from(assignedCubbyIds)[0] ?? "1A";
      const res = await uploadRiderProof({
        mode: "mock-camera",
        cubbyId: firstCubby,
      });
      if (!res.ok) {
        setUploadError(res.error ?? "Mock camera capture failed.");
      }
    } finally {
      setUploadingProof(false);
    }
  };

  const handleConfirmRackDrop = async () => {
    if (!activeWave || !allBagsPicked || !qrVerified || !hasProofPhoto) return;
    await transitionWave(activeWave.wave.waveId, {
      action: "RACK_DROP",
      riderId: "RIDER-CAMPUS-01",
      remoteDropPhotoUrl: activeWave.remoteDropPhotoUrl ?? undefined,
      dropProofPreviewUrl: activeWave.dropProofPreviewUrl ?? undefined,
      overrideSealCheck: false,
    });
  };

  const clusterInfo = activeWave
    ? formatClusterInfo(activeWave, data.restaurants)
    : null;

  const inspectedCubby =
    cubbies.find((c) => c.cubbyId === selectedCubbyId) ??
    cubbies.find((c) => c.waveId === activeWave?.wave.waveId) ??
    null;

  const inspectedOrder = inspectedCubby?.orderId
    ? waveOrders.find((o) => o.orderId === inspectedCubby.orderId) ?? null
    : null;

  const statusBadge = activeWave ? getWaveStatusBadge(activeWave.wave.status) : null;

  return (
    <div className="space-y-6">
      {/* Page Header + 5:00 SLA Pill */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-brand-orange-soft px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-brand-orange-ink">
              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
              Delivery Partner Console
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-xs font-semibold text-brand-charcoal">
              <MapPin className="h-3.5 w-3.5 text-brand-orange-ink" aria-hidden="true" />
              {activeSite?.name ?? selectedSiteId} · {gateRackId}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-brand-charcoal sm:text-3xl">
            5-Minute Rack-Drop Flow
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Single-corridor (&lt;{WAVE_RULES.maxKitchenDistanceKm} km) batched pickup,
            Gate Thermal Rack QR verification, and 4.5-bag tamper-seal drop proof.
          </p>
        </div>

        {/* 5:00 Rack-Drop SLA Indicator */}
        <div
          data-testid="rack-drop-sla-badge"
          className="flex items-center gap-3 rounded-2xl border border-brand-orange/35 bg-surface px-4 py-3 shadow-card"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-charcoal text-brand-orange">
            <Timer className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Rack-Drop SLA Target
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-extrabold text-brand-charcoal tabular-nums">
                5:00
              </span>
              <span className="text-xs font-semibold text-brand-orange-ink">
                min max gate dwell
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Rider Earnings Comparison Card */}
      <RiderEarningsCard earnings={data.riderEarnings} />

      {/* Wave Selector Bar */}
      <section
        aria-labelledby="rider-wave-selector-heading"
        className="rounded-2xl border border-line bg-surface p-4 shadow-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="rider-wave-selector-heading"
              className="text-sm font-extrabold text-brand-charcoal"
            >
              Active Waves at {activeSite?.name ?? selectedSiteId}
            </h2>
            <p className="text-xs text-slate-500">
              Select a wave window to run or inspect its 5-minute rack drop.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
            {siteWaves.length} wave{siteWaves.length === 1 ? "" : "s"} on site
          </span>
        </div>

        {siteWaves.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-line bg-canvas p-4 text-sm text-slate-600">
            No waves scheduled for {selectedSiteId}. Switch campus site in the top bar
            or{" "}
            <Link
              href="/kitchen"
              className="font-bold text-brand-orange-ink underline underline-offset-2"
            >
              open Kitchen KOT
            </Link>
            .
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {siteWaves.map((w) => {
              const isSelected = w.wave.waveId === activeWave?.wave.waveId;
              const badge = getWaveStatusBadge(w.wave.status);
              return (
                <button
                  key={w.wave.waveId}
                  type="button"
                  onClick={() => {
                    setSelectedWaveId(w.wave.waveId);
                    setQrError(null);
                    setUploadError(null);
                  }}
                  aria-pressed={isSelected}
                  className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition ${
                    isSelected
                      ? "border-brand-orange bg-brand-orange-soft shadow-sm"
                      : "border-line bg-canvas hover:border-slate-300 hover:bg-surface"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-brand-charcoal">
                      {w.wave.waveId}
                    </span>
                    <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700 tabular-nums">
                      {w.wave.windowTime} IST
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${badge.classes}`}
                    >
                      {w.wave.status}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                      {w.orders.length} bag{w.orders.length === 1 ? "" : "s"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 5-Minute Rack-Drop SLA Step Indicator */}
      {activeWave ? (
        <section
          aria-label="5-Minute Rack-Drop Progress Steps"
          className="rounded-2xl border border-line bg-surface p-4 shadow-card"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500">
                5:00 Rack-Drop SLA Pipeline
              </span>
              {statusBadge ? (
                <span
                  data-testid="active-wave-status-badge"
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${statusBadge.classes}`}
                >
                  {statusBadge.label}
                </span>
              ) : null}
            </div>
            <span className="font-mono text-xs text-slate-600 tabular-nums">
              Target Rack: <strong>{gateRackId}</strong> ·{" "}
              {activeWave.orders.length} / {activeWave.wave.targetBatch} bags
            </span>
          </div>

          <ol className="grid gap-3 md:grid-cols-3">
            <li
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                step1Done
                  ? "border-status-green/35 bg-status-green-soft"
                  : "border-line bg-canvas"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                  step1Done
                    ? "bg-status-green text-white"
                    : "bg-brand-charcoal text-white"
                }`}
              >
                {step1Done ? "✓" : "1"}
              </span>
              <div>
                <span className="block text-xs font-extrabold text-brand-charcoal">
                  Step 1: Corridor Pickup
                </span>
                <span className="text-[11px] text-slate-600">
                  {pickedOrderIds.length}/{waveOrders.length} bags picked (&lt;2 km)
                </span>
              </div>
            </li>

            <li
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                step2Done
                  ? "border-status-green/35 bg-status-green-soft"
                  : "border-line bg-canvas"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                  step2Done
                    ? "bg-status-green text-white"
                    : "bg-brand-charcoal text-white"
                }`}
              >
                {step2Done ? "✓" : "2"}
              </span>
              <div>
                <span className="block text-xs font-extrabold text-brand-charcoal">
                  Step 2: Gate QR Scan
                </span>
                <span className="text-[11px] text-slate-600">
                  {step2Done
                    ? `Verified ${gateRackId}`
                    : `Scan or verify ${gateRackId}`}
                </span>
              </div>
            </li>

            <li
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                step3Done
                  ? "border-status-green/35 bg-status-green-soft"
                  : "border-line bg-canvas"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                  step3Done
                    ? "bg-status-green text-white"
                    : "bg-brand-charcoal text-white"
                }`}
              >
                {step3Done ? "✓" : "3"}
              </span>
              <div>
                <span className="block text-xs font-extrabold text-brand-charcoal">
                  Step 3: 4.5-Bag Cubby Drop &amp; Seal Proof
                </span>
                <span className="text-[11px] text-slate-600">
                  {activeWave.wave.status === "RACK_DROPPED"
                    ? "Dropped & 15-min hold active"
                    : hasProofPhoto
                      ? "Proof attached · Ready to confirm"
                      : "Assign cubbies & upload seal photo"}
                </span>
              </div>
            </li>
          </ol>
        </section>
      ) : null}

      {/* State 1: Empty / Zero-Order Wave */}
      {!activeWave || activeWave.orders.length === 0 ? (
        <section
          data-testid="rider-empty-wave-state"
          className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center shadow-card"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-orange-soft text-brand-orange-ink">
            <Package className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-lg font-extrabold text-brand-charcoal">
            No Student Orders in {activeWave ? activeWave.wave.waveId : "Selected Wave"}
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">
            This wave currently has <span className="font-mono font-bold">0</span>{" "}
            orders, so no corridor pickup or thermal cubbies are assigned yet. Select
            another wave window or add demo student orders to test the 5-minute
            rack-drop flow.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {activeWave?.wave.status === "OPEN" ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void transitionWave(activeWave.wave.waveId, {
                    action: "SEED_DEMO_ORDERS",
                    overrideSealCheck: false,
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-xs font-extrabold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:opacity-60"
              >
                Add Demo Orders ({WAVE_RULES.minBatch}x Gate)
              </button>
            ) : null}
            <Link
              href="/kitchen"
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-canvas px-4 py-2.5 text-xs font-bold text-brand-charcoal transition hover:bg-slate-100"
            >
              Open in Kitchen KOT
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      ) : null}

      {/* State 2: Wave still in OPEN or LOCKED (Kitchen Prep) */}
      {activeWave &&
      activeWave.orders.length > 0 &&
      (activeWave.wave.status === "OPEN" || activeWave.wave.status === "LOCKED") ? (
        <section
          data-testid="kitchen-prep-guidance-banner"
          className="rounded-2xl border border-status-amber/35 bg-status-amber-soft p-5 shadow-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-status-amber shadow-sm">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-brand-charcoal">
                  Wave still in Kitchen Prep — dispatch wave first
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  <strong>{activeWave.wave.waveId}</strong> is currently{" "}
                  <span className="font-mono font-bold">{activeWave.wave.status}</span>{" "}
                  with{" "}
                  <span className="font-mono font-bold tabular-nums">
                    {activeWave.orders.length}
                  </span>{" "}
                  orders ({activeWave.sealedOrderIds.length}/
                  {activeWave.orders.length} eco-pouches sealed). Dispatch from Kitchen
                  KOT or use the convenience dispatch action below to start the
                  5-minute rider drop.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/kitchen"
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand-charcoal/20 bg-white px-4 py-2.5 text-xs font-extrabold text-brand-charcoal transition hover:bg-slate-50"
              >
                Open in Kitchen KOT
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>

              {activeWave.wave.status === "OPEN" ? (
                activeWave.orders.length < WAVE_RULES.minBatch ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void transitionWave(activeWave.wave.waveId, {
                        action: "SEED_DEMO_ORDERS",
                        overrideSealCheck: false,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2.5 text-xs font-extrabold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:opacity-60"
                  >
                    Add Demo Orders (Need {WAVE_RULES.minBatch})
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void transitionWave(activeWave.wave.waveId, {
                        action: "LOCK",
                        overrideSealCheck: false,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2.5 text-xs font-extrabold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:opacity-60"
                  >
                    {isBusy ? "Locking..." : "Lock Wave"}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void transitionWave(activeWave.wave.waveId, {
                      action: "DISPATCH",
                      riderId: "RIDER-CAMPUS-01",
                      overrideSealCheck: false,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2.5 text-xs font-extrabold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:opacity-60"
                >
                  <Truck className="h-4 w-4" aria-hidden="true" />
                  {isBusy ? "Dispatching..." : "Mark Dispatched Now"}
                </button>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* State 3: FALLBACK_ECO */}
      {activeWave && activeWave.wave.status === "FALLBACK_ECO" ? (
        <section className="rounded-2xl border border-status-red/30 bg-status-red-soft p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-status-red"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-extrabold text-status-red">
                  Wave Routed to Solo Eco Fallback
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  {activeWave.metadata.fallbackReason ??
                    "Wave did not meet the 3.0x batching threshold or 2 km kitchen corridor limit."}
                </p>
              </div>
            </div>
            <Link
              href="/kitchen"
              className="rounded-xl bg-brand-charcoal px-4 py-2 text-xs font-bold text-white"
            >
              Open in Kitchen KOT
            </Link>
          </div>
        </section>
      ) : null}

      {/* State 4: Completed Rack-Drop Receipt (RACK_DROPPED) */}
      {activeWave &&
      activeWave.orders.length > 0 &&
      activeWave.wave.status === "RACK_DROPPED" ? (
        <section
          data-testid="rack-drop-completed-receipt"
          className="space-y-5 rounded-2xl border border-status-green/35 bg-surface p-5 shadow-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-status-green text-white">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold text-brand-charcoal">
                    Rack-Drop Receipt · {activeWave.wave.waveId}
                  </h2>
                  <span className="rounded-full bg-status-green-soft px-2.5 py-0.5 font-mono text-xs font-bold text-status-green">
                    ALL CUBBIES DROPPED
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Rider{" "}
                  <span className="font-mono font-bold text-brand-charcoal">
                    {activeWave.metadata.riderId ?? "RIDER-CAMPUS-01"}
                  </span>{" "}
                  completed drop at{" "}
                  <span className="font-mono font-semibold">{gateRackId}</span>
                  {activeWave.droppedAt ? ` (${activeWave.droppedAt})` : ""}.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-status-green/30 bg-status-green-soft px-4 py-2.5 text-right">
              <span className="flex items-center justify-end gap-1.5 text-[11px] font-bold uppercase tracking-wider text-status-green">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Student Pickup Hold Window
              </span>
              <span className="font-mono text-xl font-extrabold text-status-green tabular-nums">
                {WAVE_RULES.rackPickupWindowMinutes} min
              </span>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Dropped Proof Image Preview */}
            <div className="space-y-3 rounded-xl border border-line bg-canvas p-4 lg:col-span-5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Tamper-Seal Drop Proof
              </h3>
              <div className="overflow-hidden rounded-xl border border-line bg-brand-charcoal">
                <img
                  src={activeWave.dropProofPreviewUrl ?? "/images/seal-proof-4b.jpg"}
                  alt={`Tamper-seal drop proof for ${gateRackId} wave ${activeWave.wave.waveId}`}
                  className="h-48 w-full object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="rounded-md bg-white px-2 py-1 font-mono text-[11px] font-semibold text-brand-charcoal">
                  remoteDropPhotoUrl:{" "}
                  {activeWave.remoteDropPhotoUrl ??
                    "http://localhost:3001/images/seal-proof-4b.jpg"}
                </span>
              </div>
            </div>

            {/* Dropped Cubby Grid & Order Manifest */}
            <div className="space-y-4 lg:col-span-7">
              <div>
                <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  {gateRackId} Cubby Occupancy (All Wave Cubbies Marked DROPPED)
                </h3>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {cubbies.map((cubby) => {
                    const isWaveCubby =
                      cubby.waveId === activeWave.wave.waveId ||
                      assignedCubbyIds.has(cubby.cubbyId);
                    const effectiveStatus: CubbyStatus = isWaveCubby
                      ? "DROPPED"
                      : cubby.status;
                    return (
                      <div
                        key={cubby.cubbyId}
                        className={`rounded-lg border px-2 py-2 text-center ${getCubbyStyle(
                          effectiveStatus,
                          isWaveCubby,
                          false
                        )}`}
                      >
                        <span className="block font-mono text-xs font-extrabold tabular-nums">
                          {cubby.cubbyId}
                        </span>
                        <span className="block font-mono text-[10px] font-bold">
                          {effectiveStatus}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-left text-xs">
                  <thead className="bg-canvas text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Cubby</th>
                      <th className="px-3 py-2">Order</th>
                      <th className="px-3 py-2">Student &amp; Room</th>
                      <th className="px-3 py-2">Hold Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line bg-surface">
                    {waveOrders.map((order) => {
                      const cubbyId =
                        order.cubbyId ??
                        activeWave.wave.cubbyAssignments[order.orderId] ??
                        "—";
                      return (
                        <tr key={order.orderId}>
                          <td className="px-3 py-2 font-mono font-extrabold text-brand-charcoal">
                            {cubbyId}
                          </td>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-700">
                            {order.orderId}
                          </td>
                          <td className="px-3 py-2 text-slate-700">
                            {order.studentName} ({order.roomNumber})
                          </td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-status-green-soft px-2 py-0.5 font-mono text-[10px] font-bold text-status-green">
                              DROPPED · {WAVE_RULES.rackPickupWindowMinutes}m HOLD
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* State 5: DISPATCHED — Full Interactive 3-Step Rack-Drop Workflow */}
      {activeWave &&
      activeWave.orders.length > 0 &&
      activeWave.wave.status === "DISPATCHED" ? (
        <div className="space-y-6">
          {/* STEP 1: Single-Corridor (<2 km) Batched Pickup Checklist */}
          <section
            aria-labelledby="step-1-pickup-heading"
            className="rounded-2xl border border-line bg-surface p-5 shadow-card"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-brand-charcoal px-2 py-0.5 font-mono text-xs font-extrabold text-brand-orange">
                    STEP 1
                  </span>
                  <h2
                    id="step-1-pickup-heading"
                    className="text-base font-extrabold text-brand-charcoal"
                  >
                    Single-Corridor (&lt;{WAVE_RULES.maxKitchenDistanceKm} km) Batched
                    Pickup Checklist
                  </h2>
                </div>
                {clusterInfo ? (
                  <p className="mt-1.5 text-sm text-slate-600">
                    Winning Cluster ({clusterInfo.names.length} kitchen
                    {clusterInfo.names.length === 1 ? "" : "s"}):{" "}
                    <strong className="text-brand-charcoal">
                      {clusterInfo.names.join(" + ")}
                    </strong>{" "}
                    · Pairwise distance{" "}
                    <span className="rounded bg-status-green-soft px-1.5 py-0.5 font-mono text-xs font-bold text-status-green tabular-nums">
                      {clusterInfo.distanceKm.toFixed(2)} km &le;{" "}
                      {WAVE_RULES.maxKitchenDistanceKm.toFixed(1)} km
                    </span>{" "}
                    corridor limit.
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={handleConfirmAllPicked}
                disabled={allBagsPicked}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2.5 text-xs font-extrabold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:cursor-default disabled:bg-status-green-soft disabled:text-status-green"
              >
                <PackageCheck className="h-4 w-4" aria-hidden="true" />
                {allBagsPicked
                  ? `All ${waveOrders.length} Bags Picked Up`
                  : "Confirm All Bags Picked Up"}
              </button>
            </div>

            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {waveOrders.map((order) => {
                const isPicked = pickedSet.has(order.orderId);
                const isSealed = activeWave.sealedOrderIds.includes(order.orderId);
                const assignedCubby =
                  order.cubbyId ??
                  activeWave.wave.cubbyAssignments[order.orderId] ??
                  "TBD";
                const itemCount =
                  order.items.reduce((s, i) => s + i.quantity, 0) +
                  order.instamartItems.reduce((s, i) => s + i.quantity, 0);

                return (
                  <li key={order.orderId}>
                    <label
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                        isPicked
                          ? "border-status-green/40 bg-status-green-soft/60"
                          : "border-line bg-canvas hover:border-brand-orange/60"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isPicked}
                        onChange={() => handleToggleBag(order.orderId)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 accent-brand-orange-ink"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-extrabold text-brand-charcoal">
                            {order.orderId}
                          </span>
                          <span className="rounded-md bg-brand-charcoal px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                            Cubby {assignedCubby}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-bold text-brand-charcoal">
                          {order.studentName} · Room {order.roomNumber}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded bg-white px-2 py-0.5 font-semibold text-slate-700 tabular-nums">
                            {itemCount} item{itemCount === 1 ? "" : "s"}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 font-mono font-bold ${
                              isSealed
                                ? "bg-status-green-soft text-status-green"
                                : "bg-status-amber-soft text-status-amber"
                            }`}
                          >
                            {isSealed ? "ECO-POUCH SEALED" : "KITCHEN OVERRIDE SEAL"}
                          </span>
                        </div>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* STEP 2: Gate Thermal Rack QR Scan / Code Verification */}
          <section
            aria-labelledby="step-2-qr-heading"
            className="rounded-2xl border border-line bg-surface p-5 shadow-card"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-brand-charcoal px-2 py-0.5 font-mono text-xs font-extrabold text-brand-orange">
                    STEP 2
                  </span>
                  <h2
                    id="step-2-qr-heading"
                    className="text-base font-extrabold text-brand-charcoal"
                  >
                    Gate Thermal Rack QR Scan &amp; Code Verification
                  </h2>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Target Gate Rack:{" "}
                  <strong className="font-mono text-brand-charcoal">{gateRackId}</strong>{" "}
                  · Assigned cubbies:{" "}
                  <span className="font-mono font-semibold text-brand-orange-ink">
                    {Array.from(assignedCubbyIds).join(", ") || "Auto-assign"}
                  </span>
                </p>
              </div>

              {qrVerified ? (
                <span
                  data-testid="qr-verified-badge"
                  className="inline-flex items-center gap-1.5 rounded-full border border-status-green/35 bg-status-green-soft px-3 py-1.5 font-mono text-xs font-bold text-status-green"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  RACK {gateRackId} VERIFIED
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-status-amber/35 bg-status-amber-soft px-3 py-1.5 font-mono text-xs font-bold text-status-amber">
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  AWAITING GATE SCAN
                </span>
              )}
            </div>

            <div className="mt-4 grid items-center gap-6 md:grid-cols-12">
              <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-canvas p-4 md:col-span-4">
                <QrCodeSvg
                  value={`campus-pulse://rack/${gateRackId}`}
                  size={140}
                  label={gateRackId}
                />
                <p className="mt-2 text-center font-mono text-[11px] text-slate-500">
                  campus-pulse://rack/{gateRackId}
                </p>
              </div>

              <div className="space-y-4 md:col-span-8">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleQrVerify();
                  }}
                  noValidate
                  className="space-y-3"
                >
                  <div>
                    <label
                      htmlFor="rack-qr-input"
                      className="block text-xs font-extrabold uppercase tracking-wider text-brand-charcoal"
                    >
                      Gate Rack QR Code or Seal Token
                    </label>
                    <p id="rack-qr-hint" className="mt-0.5 text-xs text-slate-500">
                      Accepts rack ID (e.g.{" "}
                      <code className="rounded bg-canvas px-1 py-0.5 font-mono">
                        {gateRackId}
                      </code>
                      ),{" "}
                      <code className="rounded bg-canvas px-1 py-0.5 font-mono">
                        campus-pulse://rack/{gateRackId}
                      </code>
                      , or assigned <code className="font-mono">CPSEAL.*</code> token.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <input
                        ref={qrInputRef}
                        id="rack-qr-input"
                        type="text"
                        value={currentQrInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQrInputByWave((prev) => ({
                            ...prev,
                            [activeWave.wave.waveId]: val,
                          }));
                          if (qrError) setQrError(null);
                        }}
                        placeholder={`Scan or enter ${gateRackId}`}
                        aria-invalid={Boolean(qrError)}
                        aria-describedby={
                          qrError ? "rack-qr-error rack-qr-hint" : "rack-qr-hint"
                        }
                        className={`min-w-[220px] flex-1 rounded-xl border bg-surface px-3.5 py-2.5 font-mono text-sm text-brand-charcoal shadow-sm transition ${
                          qrError
                            ? "border-status-red bg-status-red-soft/30"
                            : "border-line focus:border-brand-orange-ink"
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-charcoal px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-brand-charcoal-soft disabled:opacity-60"
                      >
                        Verify Rack Code
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleQrVerify(`campus-pulse://rack/${gateRackId}`)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2.5 text-xs font-extrabold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:opacity-60"
                      >
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                        Simulate Gate QR Scan
                      </button>
                    </div>
                  </div>

                  {qrError ? (
                    <div
                      id="rack-qr-error"
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-status-red/35 bg-status-red-soft px-3.5 py-2.5 text-xs font-semibold text-status-red"
                    >
                      <ShieldAlert
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{qrError}</span>
                    </div>
                  ) : null}

                  {qrVerified && !qrError ? (
                    <div className="flex items-center gap-2 rounded-xl border border-status-green/35 bg-status-green-soft px-3.5 py-2.5 text-xs font-semibold text-status-green">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Gate Thermal Rack <strong>{gateRackId}</strong> unlocked for
                        wave <strong>{activeWave.wave.waveId}</strong>
                        {activeWave.qrVerifiedAt
                          ? ` at ${activeWave.qrVerifiedAt}`
                          : ""}
                        .
                      </span>
                    </div>
                  ) : null}
                </form>
              </div>
            </div>
          </section>

          {/* STEP 3: 4.5-Bag Cubby Drop Confirmation + Tamper-Seal Photo Upload */}
          <section
            aria-labelledby="step-3-drop-heading"
            className="rounded-2xl border border-line bg-surface p-5 shadow-card"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-brand-charcoal px-2 py-0.5 font-mono text-xs font-extrabold text-brand-orange">
                    STEP 3
                  </span>
                  <h2
                    id="step-3-drop-heading"
                    className="text-base font-extrabold text-brand-charcoal"
                  >
                    {WAVE_RULES.targetBatch}-Bag Cubby Drop &amp; Tamper-Seal Photo
                    Proof
                  </h2>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Place each sealed pouch into its highlighted cubby on{" "}
                  <strong className="font-mono">{gateRackId}</strong> (1A–6D), attach
                  tamper-seal photo proof, and confirm drop.
                </p>
              </div>
              <span className="rounded-lg bg-canvas px-3 py-1.5 font-mono text-xs font-bold text-brand-charcoal tabular-nums">
                {assignedCubbyIds.size} Assigned Cubbies
              </span>
            </div>

            <div className="mt-5 grid gap-6 lg:grid-cols-12">
              {/* 24-Cubby Thermal Rack Grid */}
              <div className="space-y-3 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    24-Cubby Thermal Rack Grid ({gateRackId})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                    <span className="rounded border border-brand-orange bg-brand-orange-soft px-1.5 py-0.5 text-brand-orange-ink">
                      ASSIGNED (WAVE)
                    </span>
                    <span className="rounded border border-status-green bg-status-green-soft px-1.5 py-0.5 text-status-green">
                      DROPPED
                    </span>
                    <span className="rounded border border-line bg-canvas px-1.5 py-0.5 text-slate-600">
                      AVAILABLE
                    </span>
                  </div>
                </div>

                <div
                  role="grid"
                  aria-label={`24-cubby thermal rack grid for ${gateRackId}`}
                  className="grid grid-cols-4 gap-2 sm:grid-cols-6"
                >
                  {cubbies.map((cubby) => {
                    const isWaveCubby =
                      cubby.waveId === activeWave.wave.waveId ||
                      assignedCubbyIds.has(cubby.cubbyId);
                    const isSelected = selectedCubbyId === cubby.cubbyId;
                    return (
                      <button
                        key={cubby.cubbyId}
                        type="button"
                        onClick={() => setSelectedCubbyId(cubby.cubbyId)}
                        aria-pressed={isSelected}
                        className={`rounded-xl border px-2 py-2.5 text-center transition ${getCubbyStyle(
                          cubby.status,
                          isWaveCubby,
                          isSelected
                        )}`}
                      >
                        <span className="block font-mono text-sm font-extrabold tabular-nums">
                          {cubby.cubbyId}
                        </span>
                        <span className="mt-0.5 block truncate font-mono text-[10px] font-bold">
                          {cubby.status}
                        </span>
                        {isWaveCubby && cubby.orderId ? (
                          <span className="mt-0.5 block truncate font-mono text-[9px] opacity-85">
                            {cubby.orderId}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {inspectedCubby ? (
                  <div className="rounded-xl border border-line bg-canvas p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-extrabold text-brand-charcoal">
                        Cubby {inspectedCubby.cubbyId} · {inspectedCubby.status}
                      </span>
                      {inspectedCubby.orderId ? (
                        <span className="font-mono font-semibold text-brand-orange-ink">
                          {inspectedCubby.orderId}
                        </span>
                      ) : null}
                    </div>
                    {inspectedOrder ? (
                      <p className="mt-1 text-slate-600">
                        Student: <strong>{inspectedOrder.studentName}</strong> (Room{" "}
                        {inspectedOrder.roomNumber})
                      </p>
                    ) : (
                      <p className="mt-1 text-slate-500">
                        Click any wave cubby to inspect assigned student order and seal
                        status.
                      </p>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Tamper-Seal Photo Upload & Mock Camera Capture */}
              <div className="space-y-4 rounded-xl border border-line bg-canvas p-4 lg:col-span-5">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand-charcoal">
                    Tamper-Seal Photo Proof
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Upload a local JPEG/PNG/WebP (&le; 5 MB) or use mock camera
                    capture.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <label
                    htmlFor="tamper-seal-file-input"
                    className="block text-xs font-bold text-brand-charcoal"
                  >
                    Upload Tamper-Seal Proof Image
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="tamper-seal-file-input"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-brand-charcoal shadow-sm transition hover:border-brand-orange-ink"
                    >
                      <Upload className="h-3.5 w-3.5 text-brand-orange-ink" aria-hidden="true" />
                      Choose Image File
                    </label>
                    <input
                      ref={fileInputRef}
                      id="tamper-seal-file-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleFileUpload(e)}
                      disabled={uploadingProof || isBusy}
                      className="sr-only"
                    />

                    <button
                      type="button"
                      disabled={uploadingProof || isBusy}
                      onClick={() => void handleMockCameraCapture()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-charcoal px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-charcoal-soft disabled:opacity-60"
                    >
                      <Camera className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
                      {uploadingProof ? "Capturing..." : "Mock Camera Capture Preview"}
                    </button>
                  </div>
                </div>

                {uploadError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-status-red/35 bg-status-red-soft px-3 py-2 text-xs font-semibold text-status-red"
                  >
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{uploadError}</span>
                  </div>
                ) : null}

                {activeWave.dropProofPreviewUrl ? (
                  <div className="space-y-2">
                    <div className="relative overflow-hidden rounded-xl border border-status-green/40 bg-brand-charcoal">
                      <img
                        src={activeWave.dropProofPreviewUrl}
                        alt={`Tamper-seal proof preview for ${gateRackId} wave ${activeWave.wave.waveId}`}
                        className="h-44 w-full object-cover"
                      />
                      <div className="flex items-center justify-between bg-brand-charcoal/90 px-3 py-1.5 font-mono text-[10px] text-slate-200">
                        <span>{gateRackId} · SEAL VERIFIED</span>
                        <span>{new Date().toLocaleTimeString()}</span>
                      </div>
                    </div>
                    {activeWave.remoteDropPhotoUrl ? (
                      <div
                        data-testid="remote-drop-photo-badge"
                        className="rounded-lg border border-line bg-surface px-2.5 py-1.5 font-mono text-[11px] text-slate-600"
                      >
                        remoteDropPhotoUrl:{" "}
                        <span className="font-semibold text-brand-charcoal">
                          {activeWave.remoteDropPhotoUrl}
                        </span>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface p-4 text-center text-xs text-slate-500">
                    <Camera className="mb-1.5 h-6 w-6 text-slate-400" aria-hidden="true" />
                    <span>No tamper-seal proof image attached yet.</span>
                  </div>
                )}

                {/* Prerequisite Readiness Summary + Final CTA */}
                <div className="space-y-3 border-t border-line pt-3">
                  <ul className="space-y-1 text-xs">
                    <li
                      className={`flex items-center gap-1.5 font-semibold ${
                        allBagsPicked ? "text-status-green" : "text-slate-600"
                      }`}
                    >
                      <span>{allBagsPicked ? "✓" : "○"}</span>
                      Step 1: All {waveOrders.length} corridor bags picked up
                    </li>
                    <li
                      className={`flex items-center gap-1.5 font-semibold ${
                        qrVerified ? "text-status-green" : "text-slate-600"
                      }`}
                    >
                      <span>{qrVerified ? "✓" : "○"}</span>
                      Step 2: Gate rack {gateRackId} QR verified
                    </li>
                    <li
                      className={`flex items-center gap-1.5 font-semibold ${
                        hasProofPhoto ? "text-status-green" : "text-slate-600"
                      }`}
                    >
                      <span>{hasProofPhoto ? "✓" : "○"}</span>
                      Step 3: Tamper-seal proof photo attached
                    </li>
                  </ul>

                  <button
                    type="button"
                    disabled={
                      !allBagsPicked || !qrVerified || !hasProofPhoto || isBusy
                    }
                    onClick={() => void handleConfirmRackDrop()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-extrabold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {isBusy
                      ? "Confirming Rack Drop..."
                      : `Confirm ${WAVE_RULES.targetBatch}-Bag Rack Drop`}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
