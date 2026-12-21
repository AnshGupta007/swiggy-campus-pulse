"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertOctagon, BarChart3, Bike, ChefHat, RotateCcw } from "lucide-react";
import { useOps } from "@/components/ops/OpsProvider";

export default function OpsNotFoundPage() {
  const router = useRouter();
  const { resetDemo } = useOps();
  const [resetting, setResetting] = useState(false);

  const handleResetAndRecover = async () => {
    setResetting(true);
    try {
      await resetDemo();
      router.push("/kitchen");
    } finally {
      setResetting(false);
    }
  };

  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
      <div className="on-dark rounded-xl bg-brand-charcoal p-5 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange text-brand-charcoal">
            <AlertOctagon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-brand-orange">
              HTTP 404 · Route Not Found
            </p>
            <h1 className="text-xl font-extrabold tracking-tight">
              Ops Console Route Unavailable
            </h1>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-300">
          The requested operational view does not exist. Jump directly to any active
          Campus Pulse console or reset demo fixtures to restore default state.
        </p>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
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

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <p className="text-xs text-slate-500">
          Need a clean slate? Reset standalone fixtures and return to Kitchen KOT.
        </p>
        <button
          type="button"
          onClick={() => void handleResetAndRecover()}
          disabled={resetting}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-brand-charcoal shadow-sm transition hover:brightness-95 disabled:opacity-60"
        >
          <RotateCcw
            className={`h-4 w-4 ${resetting ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {resetting ? "Resetting State..." : "Reset Demo State & Go to Kitchen"}
        </button>
      </div>
    </section>
  );
}
