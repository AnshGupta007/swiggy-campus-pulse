"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Sparkles, Ticket, UtensilsCrossed, Wallet, X } from "lucide-react";
import { QrCodeSvg } from "@/components/QrCodeSvg";
import { useToast } from "@/components/ToastProvider";
import { formatInr, type DineCashOffer } from "@/lib/contracts";
import { DINECASH_OFFERS } from "@/lib/fixtures";
import { usePulse } from "@/lib/pulse-store";

type OfferFilter = "ALL" | "dineout" | "scenes";

export function DineCashMarketplace() {
  const { dineCashBalanceInr, redeemedVouchers, redeemOffer } = usePulse();
  const { pushToast } = useToast();
  const [filter, setFilter] = useState<OfferFilter>("ALL");
  const [pendingOffer, setPendingOffer] = useState<DineCashOffer | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pendingOffer && !dialog.open) dialog.showModal();
    if (!pendingOffer && dialog.open) dialog.close();
  }, [pendingOffer]);

  const visibleOffers =
    filter === "ALL" ? DINECASH_OFFERS : DINECASH_OFFERS.filter((o) => o.server === filter);

  const confirmRedeem = async () => {
    if (!pendingOffer || redeeming) return;
    setRedeeming(true);
    const result = await redeemOffer(pendingOffer);
    setRedeeming(false);
    setPendingOffer(null);
    pushToast(result.message, result.ok ? "success" : "warning");
  };

  return (
    <section
      aria-label="DineCash weekend redemption"
      className="space-y-5"
    >
      <div className="rounded-3xl border border-line bg-surface p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-brand-charcoal">
              DineCash weekend perks
            </h2>
            <p className="mt-0.5 text-xs text-[#4A4A58]">
              1-tap redemption via Swiggy Dineout (11 tools) &amp; Scenes (15 tools).
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-orange-soft px-3 py-1.5 text-xs font-extrabold tabular-nums text-brand-orange-ink">
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
            Balance: {formatInr(dineCashBalanceInr)}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter DineCash offers">
          {(
            [
              { id: "ALL", label: "All weekend" },
              { id: "dineout", label: "Dineout" },
              { id: "scenes", label: "Scenes" },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] rounded-full border px-3.5 text-xs font-bold ${
                  active
                    ? "border-brand-charcoal bg-brand-charcoal text-white"
                    : "border-line bg-canvas text-[#3D3D4A] hover:border-[#B5B5C6]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-3">
          {visibleOffers.map((offer) => {
            const canAfford = dineCashBalanceInr >= offer.costInr;
            const Icon = offer.server === "dineout" ? UtensilsCrossed : Ticket;
            return (
              <article
                key={offer.offerId}
                className="flex flex-col gap-3 rounded-2xl border border-line bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                        offer.server === "dineout"
                          ? "bg-status-green-soft text-status-green"
                          : "bg-[#F4EEFF] text-[#5B21B6]"
                      }`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {offer.server === "dineout" ? "Dineout" : "Scenes"}
                    </span>
                    <span className="text-[11px] font-semibold text-[#4A4A58]">
                      {offer.windowLabel}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-extrabold text-brand-charcoal">
                    {offer.title}
                  </h3>
                  <p className="text-xs font-semibold text-[#3D3D4A]">{offer.venue}</p>
                  <p className="mt-0.5 text-[11px] text-[#4A4A58]">{offer.subtitle}</p>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                  <div className="tabular-nums sm:text-right">
                    <span className="block text-sm font-extrabold text-brand-charcoal">
                      {formatInr(offer.costInr)} DineCash
                    </span>
                    <span className="block text-[11px] font-semibold text-status-green">
                      {offer.valueLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => setPendingOffer(offer)}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-brand-orange px-4 text-xs font-extrabold text-brand-charcoal disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {canAfford ? "Redeem now" : `Need ${formatInr(offer.costInr - dineCashBalanceInr)}`}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Redeemed Vouchers Wallet */}
      {redeemedVouchers.length > 0 ? (
        <section
          aria-label="Redeemed weekend vouchers"
          className="rounded-3xl border border-status-green/35 bg-surface p-5 shadow-card"
        >
          <h3 className="flex items-center gap-2 text-base font-extrabold text-brand-charcoal">
            <CheckCircle2 className="h-4 w-4 text-status-green" aria-hidden="true" />
            Your active weekend vouchers ({redeemedVouchers.length})
          </h3>
          <ul className="mt-3 space-y-3">
            {redeemedVouchers.map((voucher) => (
              <li
                key={voucher.voucherId}
                className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-canvas p-3.5"
              >
                <QrCodeSvg value={voucher.code} size={72} label={`Voucher QR for ${voucher.title}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-brand-charcoal">{voucher.title}</p>
                  <p className="text-xs text-[#4A4A58]">{voucher.venue}</p>
                  <p className="mt-1 inline-block rounded-lg bg-surface px-2.5 py-1 font-mono text-xs font-bold text-brand-charcoal border border-line">
                    {voucher.code}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Confirmation Dialog */}
      <dialog
        ref={dialogRef}
        onCancel={() => setPendingOffer(null)}
        onClose={() => setPendingOffer(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setPendingOffer(null);
        }}
        aria-labelledby="redeem-dialog-title"
        className="pulse-dialog"
      >
        {pendingOffer ? (
          <div className="mx-auto max-w-sm rounded-3xl bg-surface p-6 shadow-float">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-orange-soft text-brand-orange-ink">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 id="redeem-dialog-title" className="text-base font-extrabold text-brand-charcoal">
                  Confirm redemption
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingOffer(null)}
                aria-label="Cancel redemption"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line hover:bg-canvas"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-line bg-canvas p-4">
              <p className="text-sm font-extrabold text-brand-charcoal">{pendingOffer.title}</p>
              <p className="mt-0.5 text-xs text-[#4A4A58]">{pendingOffer.venue}</p>
              <dl className="mt-3 space-y-1 border-t border-line pt-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-[#4A4A58]">Cost</dt>
                  <dd className="font-extrabold text-brand-charcoal">
                    {formatInr(pendingOffer.costInr)} DineCash
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#4A4A58]">Remaining balance</dt>
                  <dd className="font-extrabold text-status-green">
                    {formatInr(dineCashBalanceInr - pendingOffer.costInr)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPendingOffer(null)}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-line text-xs font-bold text-brand-charcoal"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={redeeming}
                onClick={() => void confirmRedeem()}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-brand-orange text-xs font-extrabold text-brand-charcoal disabled:opacity-50"
              >
                {redeeming ? "Redeeming…" : "Confirm & get QR"}
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
