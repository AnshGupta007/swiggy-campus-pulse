"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  Flame,
  Home,
  MapPin,
  PackageCheck,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Trophy,
  Wallet,
} from "lucide-react";
import { formatInr } from "@/lib/contracts";
import { usePulse } from "@/lib/pulse-store";
import { useToast } from "./ToastProvider";
import { CartSheet } from "./home/CartSheet";

function NavLinkItem({
  href,
  label,
  active,
  icon: Icon,
  variant,
}: {
  href: string;
  label: string;
  active: boolean;
  icon: React.ComponentType<{ className?: string }>;
  variant: "rail" | "bottom";
}) {
  if (variant === "bottom") {
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors ${
          active
            ? "bg-brand-orange-soft text-brand-orange-ink"
            : "text-[#4A4A58] hover:bg-canvas hover:text-brand-charcoal"
        }`}
      >
        <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
        active
          ? "bg-brand-charcoal text-white"
          : "text-[#3D3D4A] hover:bg-canvas hover:text-brand-charcoal"
      }`}
    >
      <Icon
        className={`h-4 w-4 shrink-0 ${active ? "text-brand-orange" : "text-[#4A4A58]"}`}
        aria-hidden="true"
      />
      <span>{label}</span>
      {active ? (
        <span className="ml-auto h-2 w-2 rounded-full bg-brand-orange" aria-hidden="true" />
      ) : null}
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    sites,
    selectedSite,
    setSelectedSiteId,
    activeWaveForSite,
    mode,
    dineCashBalanceInr,
    availableMessCreditInr,
    waveStreak,
    cartCount,
    setCartOpen,
    resetDemoState,
  } = usePulse();
  const { pushToast } = useToast();

  const pickupHref = `/pickup/${activeWaveForSite.waveId === "WAVE-PG-NORTH-2230" ? "WAVE-PG-NORTH-2230" : "WAVE-HOSTEL-B-2330"}`;

  const navItems = [
    { href: "/", label: "Hub", active: pathname === "/", icon: Home },
    { href: "/copilot", label: "Copilot", active: pathname.startsWith("/copilot"), icon: Bot },
    { href: pickupHref, label: "Pickup", active: pathname.startsWith("/pickup"), icon: PackageCheck },
    { href: "/arena", label: "Arena", active: pathname.startsWith("/arena"), icon: Trophy },
  ];

  const handleReset = () => {
    resetDemoState();
    pushToast("Demo state reset to initial 11:30 PM Block B wave.", "info");
  };

  return (
    <div className="min-h-dvh bg-canvas text-brand-charcoal lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-line lg:bg-surface lg:px-4 lg:py-5">
        <Link href="/" className="mb-6 flex items-center gap-2.5 rounded-xl px-2 py-1">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange text-brand-charcoal font-extrabold text-lg shadow-sm"
          >
            S
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-extrabold leading-tight tracking-tight text-brand-charcoal">
              Campus Pulse
            </span>
            <span className="block text-xs font-medium text-[#4A4A58]">
              Swiggy Student Hub
            </span>
          </span>
        </Link>

        <nav aria-label="Primary desktop" className="flex flex-col gap-1.5">
          {navItems.map((item) => (
            <NavLinkItem key={item.href} {...item} variant="rail" />
          ))}
        </nav>

        <div className="mt-6 rounded-2xl border border-line bg-canvas p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#4A4A58]">
            <Wallet className="h-3.5 w-3.5 text-brand-orange-ink" aria-hidden="true" />
            <span>Student wallet</span>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-surface p-2.5 border border-line">
              <span className="block text-[11px] font-medium text-[#4A4A58]">DineCash</span>
              <span className="mt-0.5 block text-base font-extrabold tabular-nums text-brand-charcoal">
                {formatInr(dineCashBalanceInr)}
              </span>
            </div>
            <div className="rounded-xl bg-surface p-2.5 border border-line">
              <span className="block text-[11px] font-medium text-[#4A4A58]">Mess credit</span>
              <span className="mt-0.5 block text-base font-extrabold tabular-nums text-status-green">
                {formatInr(availableMessCreditInr)}
              </span>
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between rounded-xl bg-surface px-2.5 py-2 border border-line text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-brand-charcoal">
              <Flame className="h-3.5 w-3.5 text-brand-orange-ink" aria-hidden="true" />
              Wave streak
            </span>
            <span className="font-extrabold tabular-nums text-brand-charcoal">{waveStreak} waves</span>
          </div>
        </div>

        <div className="mt-auto space-y-2 pt-4">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-brand-orange px-3.5 py-2.5 text-sm font-bold text-brand-charcoal transition-opacity hover:opacity-95"
          >
            <span className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Wave cart
            </span>
            <span className="rounded-full bg-brand-charcoal px-2 py-0.5 text-xs font-bold tabular-nums text-white">
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-[#4A4A58] hover:bg-canvas hover:text-brand-charcoal"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset demo data
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
          <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5 lg:px-8">
            {/* Compact Mobile Brand + Site Selector */}
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href="/"
                aria-label="Swiggy Campus Pulse Home"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-orange font-extrabold text-brand-charcoal lg:hidden"
              >
                S
              </Link>
              <div className="min-w-0">
                <label htmlFor="site-selector" className="sr-only">
                  Select campus hostel or PG hub
                </label>
                <div className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-orange-ink" aria-hidden="true" />
                  <select
                    id="site-selector"
                    value={selectedSite.siteId}
                    onChange={(e) => setSelectedSiteId(e.target.value)}
                    className="min-h-[36px] max-w-[175px] cursor-pointer truncate rounded-lg border border-transparent bg-transparent pr-1 text-sm font-bold text-brand-charcoal hover:border-line hover:bg-canvas sm:max-w-[260px]"
                  >
                    {sites.map((site) => (
                      <option key={site.siteId} value={site.siteId}>
                        {site.name}{site.type === "PG_HUB" ? " (PG)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="truncate pl-4 text-[11px] font-medium text-[#4A4A58]">
                  {selectedSite.gateRackId} · {selectedSite.totalCubbies} cubbies
                </p>
              </div>
            </div>

            {/* Right Status & Quick Controls */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span
                title={`SWIGGY_MCP_MODE=${mode}`}
                className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold sm:inline-flex ${
                  mode === "live"
                    ? "border-[#0F7B4F]/30 bg-status-green-soft text-status-green"
                    : "border-line bg-canvas text-[#3D3D4A]"
                }`}
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {mode === "live" ? "Live MCP" : mode === "mock-fallback" ? "Mock fallback" : "Mock mode"}
              </span>

              <Link
                href="/arena"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-line bg-brand-orange-soft px-2.5 py-1 text-xs font-extrabold tabular-nums text-brand-orange-ink"
                aria-label={`DineCash balance ${formatInr(dineCashBalanceInr)}`}
              >
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{formatInr(dineCashBalanceInr)}</span>
              </Link>

              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label={`Open wave cart with ${cartCount} items`}
                className="relative inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl bg-brand-charcoal px-2.5 text-xs font-bold text-white lg:hidden"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                {cartCount > 0 ? (
                  <span className="ml-1 tabular-nums text-brand-orange">{cartCount}</span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset demo data"
                title="Reset demo data"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-line bg-surface text-[#4A4A58] hover:bg-canvas hover:text-brand-charcoal lg:hidden"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <main className="main-bottom-clearance mx-auto w-full max-w-[1120px] flex-1 px-3.5 pt-4 sm:px-5 lg:px-8 lg:pt-6">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="Primary"
        className="safe-bottom-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex max-w-md items-center gap-1 pt-1">
          {navItems.map((item) => (
            <NavLinkItem key={item.href} {...item} variant="bottom" />
          ))}
        </div>
      </nav>

      {/* Global Wave Cart Drawer */}
      <CartSheet />
    </div>
  );
}
