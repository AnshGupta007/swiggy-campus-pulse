"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  Bike,
  CheckCircle2,
  ChefHat,
  MapPin,
  RefreshCw,
  RotateCcw,
  X,
} from "lucide-react";
import { useOps } from "./OpsProvider";
import { ConnectionBanner } from "./ConnectionBanner";
import type { ConnectionStatus } from "@/lib/types";

interface NavRoleItem {
  href: "/kitchen" | "/rider" | "/admin";
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}

const ROLE_NAV_ITEMS: NavRoleItem[] = [
  {
    href: "/kitchen",
    label: "Kitchen KOT",
    shortLabel: "Kitchen",
    subtitle: "Batched wave prep & eco-seal",
    icon: ChefHat,
  },
  {
    href: "/rider",
    label: "Rider Rack-Drop",
    shortLabel: "Rider",
    subtitle: "5-min QR drop & seal proof",
    icon: Bike,
  },
  {
    href: "/admin",
    label: "Admin, Mess & 3P",
    shortLabel: "Admin",
    subtitle: "Gate congestion, mess & capex",
    icon: BarChart3,
  },
];

const FALLBACK_SITES = [
  {
    siteId: "SITE-HOSTEL-B",
    name: "Hostel Block B Main Gate",
    gateRackId: "RACK-B-01",
  },
  {
    siteId: "SITE-HOSTEL-A",
    name: "Hostel Block A Quadrangle",
    gateRackId: "RACK-A-01",
  },
  {
    siteId: "SITE-PG-NORTH",
    name: "North Campus PG Hub",
    gateRackId: "RACK-PG-01",
  },
] as const;

function getTelemetryPillStyle(status: ConnectionStatus | undefined): {
  dotClass: string;
  pillClass: string;
  label: ConnectionStatus;
} {
  if (status === "LIVE_WAVE_ENGINE") {
    return {
      dotClass: "bg-emerald-400",
      pillClass: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
      label: "LIVE_WAVE_ENGINE",
    };
  }
  if (status === "DEGRADED_FALLBACK") {
    return {
      dotClass: "bg-amber-400",
      pillClass: "border-amber-400/45 bg-amber-500/20 text-amber-200",
      label: "DEGRADED_FALLBACK",
    };
  }
  return {
    dotClass: "bg-brand-orange",
    pillClass: "border-white/20 bg-white/10 text-slate-100",
    label: "STANDALONE_MOCK",
  };
}

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    data,
    loading,
    selectedSiteId,
    setSelectedSiteId,
    siteWaves,
    actionBanner,
    clearActionBanner,
    refreshBootstrap,
    resetDemo,
  } = useOps();

  const siteOptions =
    data?.sites && data.sites.length > 0 ? data.sites : FALLBACK_SITES;
  const activeSite =
    siteOptions.find((s) => s.siteId === selectedSiteId) ?? siteOptions[0];
  const telemetry = getTelemetryPillStyle(data?.connectionStatus);
  const mcpMode = data?.mcpMode ?? "mock";

  return (
    <div className="min-h-screen bg-canvas text-brand-charcoal">
      {/* Persistent Charcoal Top Header */}
      <header className="on-dark sticky top-0 z-40 border-b border-white/10 bg-brand-charcoal text-white shadow-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand Mark */}
          <div className="flex items-center gap-3">
            <Link
              href="/kitchen"
              className="group flex items-center gap-2.5 rounded-xl pr-2 focus-visible:outline-none"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-orange text-sm font-extrabold tracking-tight text-brand-charcoal shadow-sm transition group-hover:scale-[1.03]">
                CP
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold tracking-tight text-white sm:text-base">
                    Swiggy Campus Pulse
                  </span>
                  <span className="hidden rounded-md bg-brand-orange/20 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-brand-orange sm:inline-block">
                    OPS :3001
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Food for Thought 2.0 · Zero-Login Operations Console
                </p>
              </div>
            </Link>
          </div>

          {/* Primary Top Role Switcher Tabs (Desktop & Tablet) */}
          <nav
            aria-label="Operational Role Switcher"
            className="hidden items-center gap-1.5 rounded-xl bg-brand-charcoal-soft p-1 md:flex"
          >
            {ROLE_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    isActive
                      ? "bg-brand-orange text-brand-charcoal shadow-sm"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Operational Controls: Site Selector, Telemetry, MCP Badge, Sync & Reset */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Campus Site Selector */}
            <label className="sr-only" htmlFor="ops-site-selector">
              Campus Site
            </label>
            <div className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-brand-charcoal-soft px-2.5 py-1.5">
              <MapPin
                className="h-3.5 w-3.5 shrink-0 text-brand-orange"
                aria-hidden="true"
              />
              <select
                id="ops-site-selector"
                aria-label="Campus Site"
                value={selectedSiteId}
                onChange={(e) => setSelectedSiteId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-white focus:outline-none"
              >
                {siteOptions.map((site) => (
                  <option
                    key={site.siteId}
                    value={site.siteId}
                    className="bg-brand-charcoal text-white"
                  >
                    {site.siteId} ({site.gateRackId})
                  </option>
                ))}
              </select>
            </div>

            {/* Connection Telemetry Pill */}
            <span
              data-testid="telemetry-pill"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tracking-tight ${telemetry.pillClass}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${telemetry.dotClass}`}
                aria-hidden="true"
              />
              {telemetry.label}
            </span>

            {/* SWIGGY_MCP_MODE Badge */}
            <span
              data-testid="mcp-mode-badge"
              className="hidden items-center rounded-md border border-white/15 bg-white/5 px-2 py-1 font-mono text-[11px] font-semibold text-slate-200 xl:inline-flex"
              title="Configured SWIGGY_MCP_MODE"
            >
              SWIGGY_MCP_MODE={mcpMode}
            </span>

            {/* Sync Port 4001 Button */}
            <button
              type="button"
              onClick={() => void refreshBootstrap(selectedSiteId)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-brand-charcoal-soft px-3 py-1.5 text-xs font-semibold text-white transition hover:border-brand-orange/60 hover:bg-white/10 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-brand-orange ${
                  loading ? "animate-spin" : ""
                }`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Sync Port 4001</span>
              <span className="sm:hidden">Sync</span>
            </button>

            {/* Reset Demo Button */}
            <button
              type="button"
              onClick={() => void resetDemo()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-orange/40 bg-brand-orange/15 px-3 py-1.5 text-xs font-bold text-brand-orange transition hover:bg-brand-orange hover:text-brand-charcoal disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Reset Demo</span>
              <span className="sm:hidden">Reset</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Console Frame: Desktop Sidebar Rail + Content */}
      <div className="mx-auto flex max-w-[1440px] gap-6 px-4 pt-5 sm:px-6">
        {/* Desktop Sidebar Role Switcher & Site Context */}
        <aside
          aria-label="Operations Sidebar"
          className="hidden w-64 shrink-0 lg:block"
        >
          <div className="sticky top-20 space-y-4">
            <div className="rounded-2xl border border-line bg-surface p-3 shadow-card">
              <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Ops Role Consoles
              </p>
              <nav aria-label="Sidebar Role Navigation" className="space-y-1">
                {ROLE_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={`group flex items-start gap-3 rounded-xl border px-3 py-2.5 transition ${
                        isActive
                          ? "border-brand-orange bg-brand-orange-soft text-brand-charcoal shadow-sm"
                          : "border-transparent text-slate-700 hover:border-line hover:bg-canvas"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          isActive
                            ? "bg-brand-orange text-brand-charcoal"
                            : "bg-canvas text-brand-charcoal group-hover:bg-white"
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden={true} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold leading-tight">
                            {item.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.subtitle}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </nav>
            </div>

            {/* Active Campus Site Telemetry Card */}
            <div className="rounded-2xl border border-line bg-brand-charcoal p-4 text-white shadow-card">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-brand-orange">
                  Active Gate Site
                </span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
                  {activeSite?.gateRackId ?? "RACK-B-01"}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-bold leading-snug">
                {activeSite?.name ?? "Hostel Block B Main Gate"}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-xs">
                <div>
                  <span className="block text-[11px] text-slate-400">Site Waves</span>
                  <span className="font-mono text-base font-bold text-white tabular-nums">
                    {siteWaves.length}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-400">MCP Mode</span>
                  <span className="font-mono text-base font-bold uppercase text-brand-orange">
                    {mcpMode}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Primary View Content */}
        <main className="ops-main-clearance min-w-0 flex-1">
          <ConnectionBanner />

          {actionBanner ? (
            <div
              role={actionBanner.type === "error" ? "alert" : "status"}
              className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm shadow-sm ${
                actionBanner.type === "error"
                  ? "border-status-red/30 bg-status-red-soft text-status-red"
                  : actionBanner.type === "warning"
                    ? "border-status-amber/35 bg-status-amber-soft text-status-amber"
                    : "border-status-green/30 bg-status-green-soft text-status-green"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {actionBanner.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="font-medium">{actionBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={clearActionBanner}
                aria-label="Dismiss notification"
                className="rounded-md p-1 opacity-75 transition hover:opacity-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {children}
        </main>
      </div>

      {/* Mobile Bottom Role Navigation Bar */}
      <nav
        aria-label="Mobile Role Switcher"
        className="on-dark safe-bottom-bar fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-brand-charcoal/95 backdrop-blur md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-1 pt-1.5">
          {ROLE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold transition ${
                  isActive
                    ? "bg-brand-orange text-brand-charcoal"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden={true} />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
