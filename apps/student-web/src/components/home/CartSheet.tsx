"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Minus, Plus, ShoppingBag, Sparkles, Users, X } from "lucide-react";
import { AccessibleSwitch } from "@/components/AccessibleSwitch";
import { useToast } from "@/components/ToastProvider";
import { PRICING_RULES, formatInr } from "@/lib/contracts";
import { WAVE_DISPLAY_META } from "@/lib/fixtures";
import { usePulse } from "@/lib/pulse-store";

export function CartSheet() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const { pushToast } = useToast();
  const [joining, setJoining] = useState(false);

  const {
    cartOpen,
    setCartOpen,
    foodCart,
    instamartCart,
    cartCount,
    cartPricing,
    addFoodItem,
    decFoodItem,
    addInstamartItem,
    decInstamartItem,
    availableMessCreditInr,
    applyMessCredit,
    setApplyMessCredit,
    activeWaveForSite,
    joinWaveFromCart,
  } = usePulse();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (cartOpen && !dialog.open) {
      dialog.showModal();
    } else if (!cartOpen && dialog.open) {
      dialog.close();
    }
  }, [cartOpen]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      setCartOpen(false);
    }
  };

  const handleJoin = async () => {
    setJoining(true);
    const result = await joinWaveFromCart();
    setJoining(false);
    if (!result.ok) {
      pushToast(result.message, "warning");
      return;
    }
    pushToast(result.message, "success");
    router.push(`/pickup/${result.waveId}`);
  };

  const waveLabel = WAVE_DISPLAY_META[activeWaveForSite.waveId]?.label ?? activeWaveForSite.waveId;

  return (
    <dialog
      ref={dialogRef}
      onCancel={() => setCartOpen(false)}
      onClose={() => setCartOpen(false)}
      onClick={handleBackdropClick}
      aria-labelledby="wave-cart-title"
      className="pulse-sheet"
    >
      <div className="flex max-h-[88dvh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-float md:rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-orange-soft text-brand-orange-ink">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="wave-cart-title" className="text-base font-extrabold text-brand-charcoal">
                Wave cart ({cartCount})
              </h2>
              <p className="text-xs text-[#4A4A58]">{waveLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close wave cart"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line text-brand-charcoal hover:bg-canvas"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {cartCount === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-canvas p-6 text-center">
              <p className="text-sm font-bold text-brand-charcoal">Your wave cart is empty</p>
              <p className="mt-1 text-xs text-[#4A4A58]">
                Add a 99-Store combo, EatRight bowl, or Instamart Night-Drop bundle to lock ₹0 delivery.
              </p>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="mt-4 inline-flex min-h-[40px] items-center rounded-xl bg-brand-orange px-4 text-xs font-extrabold text-brand-charcoal"
              >
                Browse wave partners
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {foodCart.map((entry) => (
                  <div
                    key={entry.item.itemId}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-canvas p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-brand-charcoal">
                        {entry.item.name}
                      </p>
                      <p className="text-xs text-[#4A4A58] tabular-nums">
                        {formatInr(entry.item.priceInr)} · {entry.item.restaurantName}
                      </p>
                    </div>
                    <div className="inline-flex items-center rounded-xl bg-brand-charcoal text-white">
                      <button
                        type="button"
                        onClick={() => decFoodItem(entry.item.itemId)}
                        aria-label={`Remove one ${entry.item.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-l-xl hover:bg-white/10"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="min-w-[20px] text-center text-xs font-bold tabular-nums">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => addFoodItem(entry.item)}
                        aria-label={`Add one more ${entry.item.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-r-xl hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}

                {instamartCart.map((entry) => (
                  <div
                    key={entry.sku.skuId}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-canvas p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-brand-charcoal">
                        {entry.sku.name}
                      </p>
                      <p className="text-xs text-brand-orange-ink tabular-nums">
                        {formatInr(entry.sku.priceInr)} · Instamart Night-Drop
                      </p>
                    </div>
                    <div className="inline-flex items-center rounded-xl bg-brand-charcoal text-white">
                      <button
                        type="button"
                        onClick={() => decInstamartItem(entry.sku.skuId)}
                        aria-label={`Remove one ${entry.sku.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-l-xl hover:bg-white/10"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="min-w-[20px] text-center text-xs font-bold tabular-nums">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => addInstamartItem(entry.sku)}
                        aria-label={`Add one more ${entry.sku.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-r-xl hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {!cartPricing.instamartMinCartSatisfied ? (
                <div className="flex items-start gap-2 rounded-2xl border border-status-amber/40 bg-status-amber-soft p-3 text-xs text-status-amber">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p className="font-semibold">
                    Instamart Night-Drop minimum is ₹{PRICING_RULES.INSTAMART_MIN_CART_INR}. Add{" "}
                    {formatInr(cartPricing.instamartShortfallInr)} more to unlock wave checkout.
                  </p>
                </div>
              ) : null}

              {availableMessCreditInr > 0 ? (
                <div className="rounded-2xl border border-line bg-status-green-soft/70 px-3.5 py-2">
                  <AccessibleSwitch
                    id="cart-mess-credit-switch"
                    checked={applyMessCredit}
                    onChange={setApplyMessCredit}
                    label={`Apply ₹${Math.min(availableMessCreditInr, PRICING_RULES.MESS_SKIP_STUDENT_CREDIT_INR)} CampusCredit`}
                    description={`You have ${formatInr(availableMessCreditInr)} liquid Mess-Skip balance`}
                    tone="charcoal"
                  />
                </div>
              ) : null}

              <dl className="space-y-1.5 rounded-2xl border border-line bg-canvas p-4 text-xs tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-[#4A4A58]">Item subtotal</dt>
                  <dd className="font-semibold text-brand-charcoal">
                    {formatInr(cartPricing.subtotalInr, { alwaysShowDecimals: true })}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#4A4A58]">Wave delivery fee</dt>
                  <dd className={cartPricing.deliveryFeeInr === 0 ? "font-bold text-status-green" : "font-semibold"}>
                    {formatInr(cartPricing.deliveryFeeInr, { alwaysShowDecimals: true })}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#4A4A58]">Wave packaging fee</dt>
                  <dd className={cartPricing.packagingFeeInr === 0 ? "font-bold text-status-green" : "font-semibold"}>
                    {formatInr(cartPricing.packagingFeeInr, { alwaysShowDecimals: true })}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#4A4A58]">Flat campus fee</dt>
                  <dd className="font-semibold text-brand-charcoal">
                    {formatInr(cartPricing.flatCampusFeeInr, { alwaysShowDecimals: true })}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#4A4A58]">Delivery GST (5%) + Gig Welfare Cess (3%)</dt>
                  <dd className="font-semibold text-brand-charcoal">
                    {formatInr(cartPricing.deliveryGstInr + cartPricing.gigWelfareCessInr, {
                      alwaysShowDecimals: true,
                    })}
                  </dd>
                </div>
                {cartPricing.creditsAppliedInr > 0 ? (
                  <div className="flex justify-between font-bold text-status-green">
                    <dt>Mess-Skip CampusCredit</dt>
                    <dd>-{formatInr(cartPricing.creditsAppliedInr, { alwaysShowDecimals: true })}</dd>
                  </div>
                ) : null}
                <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-extrabold text-brand-charcoal">
                  <dt>Total payable</dt>
                  <dd>{formatInr(cartPricing.totalPayableInr, { alwaysShowDecimals: true })}</dd>
                </div>
                {cartPricing.dineCashEarnedInr > 0 ? (
                  <div className="flex items-center gap-1 pt-1 text-[11px] font-bold text-brand-orange-ink">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Earns +{formatInr(cartPricing.dineCashEarnedInr)} DineCash on lock</span>
                  </div>
                ) : null}
              </dl>
            </>
          )}
        </div>

        {cartCount > 0 ? (
          <div className="border-t border-line bg-surface px-5 py-4 space-y-2 safe-bottom-bar">
            <button
              type="button"
              disabled={joining || !cartPricing.instamartMinCartSatisfied}
              onClick={handleJoin}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-brand-orange px-4 text-sm font-extrabold text-brand-charcoal disabled:cursor-not-allowed disabled:opacity-50"
            >
              {joining
                ? "Locking your slot…"
                : `Join wave · ${formatInr(cartPricing.totalPayableInr, { alwaysShowDecimals: true })}`}
            </button>
            <Link
              href="/copilot"
              onClick={() => setCartOpen(false)}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-line bg-canvas text-xs font-bold text-brand-charcoal hover:border-[#B5B5C6]"
            >
              <Users className="h-3.5 w-3.5 text-brand-orange-ink" aria-hidden="true" />
              <span>Split this bill with squad in Copilot</span>
            </Link>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
