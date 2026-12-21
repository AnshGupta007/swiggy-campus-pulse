"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  Bike,
  ChefHat,
  RefreshCw,
  RotateCcw,
} from "lucide-react";

export default function OpsErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [resetting, setResetting] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  useEffect(() => {
    console.error("[ops-web] Error boundary caught:", error);
  }, [error]);

  const handleResetStore = async () => {
    setResetting(true);
    setResetFeedback(null);
    try {
      const res = await fetch("/api/ops/reset", { method: "POST" });
      if (!res.ok) {
        setResetFeedback(`Reset failed with HTTP ${res.status}`);
        return;
      }
      setResetFeedback("Ops store reset to deterministic fixtures.");
      reset();
    } catch (err) {
      setResetFeedback(
        err instanceof Error ? err.message : "Failed to contact /api/ops/reset"
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <section
      role="alert"
      className="mx-auto max-w-2xl rounded-2xl border border-status-red/30 bg-surface p-6 shadow-card sm:p-8"
    >
      <div className="on-dark rounded-xl bg-brand-charcoal p-5 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange text-brand-charcoal">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-brand-orange">
              Operational Recovery Mode
            </p>
            <h1 className="text-xl font-extrabold tracking-tight">
              Something interrupted this Ops view
            </h1>
          </div>
        </div>
        <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 font-mono text-xs text-slate-200">
          {error.message || "Unexpected client rendering error"}
          {error.digest ? ` (digest: ${error.digest})` : ""}
        </p>
      </div>

      {resetFeedback ? (
        <p className="mt-4 rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-brand-charcoal">
          {resetFeedback}
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-charcoal px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-charcoal-soft"
        >
          <RefreshCw className="h-4 w-4 text-brand-orange" aria-hidden="true" />
          Retry Current View
        </button>

        <button
          type="button"
          onClick={() => void handleResetStore()}
          disabled={resetting}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-brand-charcoal transition hover:brightness-95 disabled:opacity-60"
        >
          <RotateCcw
            className={`h-4 w-4 ${resetting ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {resetting ? "Resetting Store..." : "Reset Ops State (POST /api/ops/reset)"}
        </button>
      </div>

      <div className="mt-6 grid gap-3 border-t border-line pt-5 sm:grid-cols-3">
        <Link
          href="/kitchen"
          className="flex items-center gap-2.5 rounded-xl border border-line bg-canvas px-4 py-3 text-sm font-bold text-brand-charcoal transition hover:border-brand-orange hover:bg-brand-orange-soft"
        >
          <ChefHat className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          <span>Kitchen KOT</span>
        </Link>
        <Link
          href="/rider"
          className="flex items-center gap-2.5 rounded-xl border border-line bg-canvas px-4 py-3 text-sm font-bold text-brand-charcoal transition hover:border-brand-orange hover:bg-brand-orange-soft"
        >
          <Bike className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          <span>Rider Rack-Drop</span>
        </Link>
        <Link
          href="/admin"
          className="flex items-center gap-2.5 rounded-xl border border-line bg-canvas px-4 py-3 text-sm font-bold text-brand-charcoal transition hover:border-brand-orange hover:bg-brand-orange-soft"
        >
          <BarChart3 className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
          <span>Admin, Mess &amp; 3P</span>
        </Link>
      </div>
    </section>
  );
}
