"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  LockOpen,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { QrCodeSvg } from "@/components/QrCodeSvg";
import { useToast } from "@/components/ToastProvider";
import type { RackCubby, WaveOrder } from "@/lib/contracts";
import { WAVE_DISPLAY_META } from "@/lib/fixtures";
import { usePulse } from "@/lib/pulse-store";

const LIFECYCLE_STEPS = [
  { key: "OPEN", label: "Open" },
  { key: "LOCKED", label: "Locked" },
  { key: "DISPATCHED", label: "Dispatched" },
  { key: "RACK_DROPPED", label: "Rack dropped" },
  { key: "UNLOCKED", label: "Unlocked" },
] as const;

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function PickupPassTicket({
  wave,
  rackId,
  cubby,
}: {
  wave: WaveOrder;
  rackId: string;
  cubby: RackCubby;
}) {
  const { unlockCubby, waveCountdowns } = usePulse();
  const { pushToast } = useToast();
  const qrDialogRef = useRef<HTMLDialogElement | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [holdSeconds, setHoldSeconds] = useState(
    WAVE_DISPLAY_META[wave.waveId]?.pickupHoldSecondsLeft ?? 14 * 60
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setHoldSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const dialog = qrDialogRef.current;
    if (!dialog) return;
    if (qrOpen && !dialog.open) dialog.showModal();
    if (!qrOpen && dialog.open) dialog.close();
  }, [qrOpen]);

  const meta = WAVE_DISPLAY_META[wave.waveId];
  const isFallback = wave.status === "FALLBACK_ECO";
  const isUnlocked = cubby.status === "UNLOCKED";
  const waveEtaLeft = waveCountdowns[wave.waveId] ?? 0;

  const currentStageIndex = isUnlocked
    ? 4
    : wave.status === "RACK_DROPPED"
      ? 3
      : wave.status === "DISPATCHED"
        ? 2
        : wave.status === "LOCKED"
          ? 1
          : 3; // For demo preview of the flagship 11:30 PM drop pass, highlight ready-at-rack #4B

  const qrPayload = JSON.stringify({
    rackId,
    cubbyId: cubby.cubbyId,
    waveId: wave.waveId,
    sealToken: cubby.sealToken ?? `SEAL-${rackId}-${cubby.cubbyId}`,
  });

  const handleUnlock = async (opts?: { otp?: string }) => {
    if (unlocking || isUnlocked || isFallback) return;
    setUnlocking(true);
    const result = await unlockCubby({
      rackId,
      waveId: wave.waveId,
      cubbyId: cubby.cubbyId,
      otp: opts?.otp,
      qrSealToken: cubby.sealToken ?? `SEAL-${rackId}-${cubby.cubbyId}`,
    });
    setUnlocking(false);
    if (!result.ok) {
      pushToast(result.message, "warning");
      return;
    }
    setOtpOpen(false);
    setQrOpen(false);
    pushToast(result.message, "success");
  };

  if (isFallback) {
    return (
      <section
        aria-label="Fallback Eco delivery status"
        className="rounded-3xl border border-status-amber/40 bg-status-amber-soft p-6 shadow-card"
      >
        <div className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-extrabold text-status-amber">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>FALLBACK_ECO routing</span>
        </div>
        <h1 className="mt-3 text-xl font-extrabold text-brand-charcoal">
          {meta?.label ?? wave.waveId} did not hit 3.0x batch gate
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#3D3D4A]">
          Only {wave.ordersCount}/3 orders joined before cutoff. Orders were routed directly via Eco
          Saver solo delivery instead of holding a thermal cubby at Gate Rack {rackId}.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/pickup/WAVE-HOSTEL-B-2330"
            className="inline-flex min-h-[42px] items-center rounded-xl bg-brand-charcoal px-4 text-xs font-extrabold text-white"
          >
            View Block B #4B rack pass
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[42px] items-center rounded-xl border border-line bg-surface px-4 text-xs font-bold text-brand-charcoal"
          >
            Back to hub
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Thermal rack pickup pass"
      className="on-dark relative overflow-hidden rounded-3xl bg-brand-charcoal p-6 text-white shadow-float"
    >
      {/* Top Row: Status + Timer */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
            isUnlocked
              ? "bg-[#0F7B4F] text-white"
              : cubby.tamperSealVerified
                ? "bg-white/15 text-white"
                : "bg-status-red text-white"
          }`}
        >
          {isUnlocked ? (
            <>
              <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unlocked &amp; picked up</span>
            </>
          ) : cubby.tamperSealVerified ? (
            <>
              <ShieldCheck className="h-3.5 w-3.5 text-[#4CE09B]" aria-hidden="true" />
              <span>Thermal cubby ready</span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tamper seal alert</span>
            </>
          )}
        </span>

        {!isUnlocked ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-orange px-3 py-1 text-xs font-extrabold tabular-nums text-brand-charcoal">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Hold {formatTimer(holdSeconds)}
          </span>
        ) : null}
      </div>

      {/* Hero Cubby Assignment */}
      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-white/75">{meta?.label ?? wave.waveId}</p>
          <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-white tabular-nums sm:text-5xl">
            Cubby #{cubby.cubbyId}
          </h1>
          <p className="mt-1.5 text-sm font-medium text-white/85">
            Gate locker {rackId} · {meta?.etaLabel ?? "Dropped in thermal bay"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setQrOpen(true)}
          aria-label="Enlarge QR unlock pass"
          className="shrink-0 rounded-2xl bg-white p-1.5 shadow transition-transform hover:scale-[1.03]"
        >
          <QrCodeSvg value={qrPayload} size={74} label={`QR code for cubby ${cubby.cubbyId}`} />
        </button>
      </div>

      {/* Wave ETA & Batch Pill Strip */}
      <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-bold">
        <span className="rounded-lg bg-white/10 px-2.5 py-1 tabular-nums">
          Wave ID: <code className="font-mono">{wave.waveId}</code>
        </span>
        <span className="rounded-lg bg-white/10 px-2.5 py-1 tabular-nums">
          {wave.ordersCount} batched orders ({wave.ordersCount}.0x)
        </span>
        {waveEtaLeft > 0 ? (
          <span className="rounded-lg bg-white/10 px-2.5 py-1 tabular-nums">
            Window closes in {formatTimer(waveEtaLeft)}
          </span>
        ) : null}
      </div>

      {/* Perforated Boarding-Pass Divider */}
      <div className="ticket-divider my-6" />

      {/* 5-Stage Lifecycle Stepper */}
      <ol aria-label="Wave delivery status steps" className="grid grid-cols-5 gap-1.5">
        {LIFECYCLE_STEPS.map((step, idx) => {
          const done = idx <= currentStageIndex;
          return (
            <li key={step.key} className="flex flex-col items-center text-center">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-extrabold ${
                  done
                    ? isUnlocked && idx === 4
                      ? "bg-[#4CE09B] text-brand-charcoal"
                      : "bg-brand-orange text-brand-charcoal"
                    : "bg-white/15 text-white/60"
                }`}
              >
                {done ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : idx + 1}
              </span>
              <span
                className={`mt-1.5 text-[10px] font-semibold leading-tight ${
                  done ? "text-white" : "text-white/55"
                }`}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Primary Unlock Actions */}
      <div className="mt-6 space-y-2.5">
        {isUnlocked ? (
          <div className="rounded-2xl border border-[#4CE09B]/40 bg-[#0F7B4F]/30 p-4 text-center">
            <p className="flex items-center justify-center gap-2 text-sm font-extrabold text-white">
              <CheckCircle2 className="h-4 w-4 text-[#4CE09B]" aria-hidden="true" />
              Cubby #{cubby.cubbyId} unlocked
            </p>
            <p className="mt-1 text-xs text-white/85 tabular-nums">
              {cubby.unlockedAt
                ? `Released at ${new Date(cubby.unlockedAt).toLocaleTimeString("en-IN", {
                    hour: "numeric",
                    minute: "2-digit",
                  })}`
                : "Released successfully"}{" "}
              · +₹10 DineCash earned
            </p>
            <Link
              href="/arena"
              className="mt-3 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-brand-orange px-4 text-xs font-extrabold text-brand-charcoal"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Spend DineCash in Arena
            </Link>
          </div>
        ) : (
          <>
            <button
              type="button"
              disabled={unlocking || !cubby.tamperSealVerified}
              onClick={() => void handleUnlock()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 text-sm font-extrabold text-brand-charcoal transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {unlocking ? (
                <span>Verifying seal token…</span>
              ) : !cubby.tamperSealVerified ? (
                <>
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>Unlock blocked (tamper alert)</span>
                </>
              ) : (
                <>
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  <span>1-tap QR unlock cubby #{cubby.cubbyId}</span>
                </>
              )}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/5 px-3 text-xs font-bold text-white hover:bg-white/10"
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show QR pass</span>
              </button>
              <button
                type="button"
                onClick={() => setOtpOpen((v) => !v)}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/5 px-3 text-xs font-bold text-white hover:bg-white/10"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>6-digit OTP</span>
              </button>
            </div>
          </>
        )}

        {otpOpen && !isUnlocked ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleUnlock({ otp: otpInput });
            }}
            className="rounded-2xl border border-white/20 bg-white/10 p-3.5"
          >
            <label htmlFor="otp-input" className="block text-xs font-semibold text-white/90">
              Enter 6-digit rack OTP (demo: <code className="font-mono font-bold text-brand-orange">{cubby.otp ?? "482913"}</code>)
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                placeholder="482913"
                className="min-h-[42px] min-w-0 flex-1 rounded-xl bg-white px-3 font-mono text-sm font-bold tracking-widest text-brand-charcoal"
              />
              <button
                type="submit"
                disabled={otpInput.length !== 6 || unlocking}
                className="min-h-[42px] rounded-xl bg-brand-orange px-4 text-xs font-extrabold text-brand-charcoal disabled:opacity-50"
              >
                Verify
              </button>
            </div>
          </form>
        ) : null}
      </div>

      {/* Enlarged QR Pass Modal */}
      <dialog
        ref={qrDialogRef}
        onCancel={() => setQrOpen(false)}
        onClose={() => setQrOpen(false)}
        onClick={(e) => {
          if (e.target === qrDialogRef.current) setQrOpen(false);
        }}
        aria-labelledby="qr-modal-title"
        className="pulse-dialog"
      >
        <div className="mx-auto max-w-sm rounded-3xl bg-surface p-6 text-center text-brand-charcoal shadow-float">
          <div className="flex items-center justify-between">
            <h2 id="qr-modal-title" className="text-base font-extrabold">
              Scan at {rackId}
            </h2>
            <button
              type="button"
              onClick={() => setQrOpen(false)}
              aria-label="Close QR pass"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line hover:bg-canvas"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-xs text-[#4A4A58]">
            Hold near the passive optical reader for Cubby #{cubby.cubbyId}.
          </p>
          <div className="mt-4 flex justify-center">
            <QrCodeSvg value={qrPayload} size={210} label={`Full-size QR code for cubby ${cubby.cubbyId}`} />
          </div>
          <p className="mt-3 rounded-xl bg-canvas px-3 py-2 font-mono text-[11px] font-bold text-brand-charcoal">
            {cubby.sealToken ?? `SEAL-${rackId}-${cubby.cubbyId}`}
          </p>
          {!isUnlocked ? (
            <button
              type="button"
              disabled={!cubby.tamperSealVerified}
              onClick={() => void handleUnlock()}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-brand-orange text-sm font-extrabold text-brand-charcoal disabled:opacity-50"
            >
              Simulate scan &amp; unlock #{cubby.cubbyId}
            </button>
          ) : null}
        </div>
      </dialog>
    </section>
  );
}
