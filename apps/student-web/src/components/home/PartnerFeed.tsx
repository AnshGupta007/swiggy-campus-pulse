"use client";

import React, { useMemo, useState } from "react";
import { Clock, Minus, Plus, ShieldCheck, ShoppingBag, Sparkles, Zap } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { PRICING_RULES, formatInr, type FeedFilter } from "@/lib/contracts";
import { FOOD_CATALOG, INSTAMART_CATALOG } from "@/lib/fixtures";
import { usePulse } from "@/lib/pulse-store";

const FILTER_TABS: Array<{ id: FeedFilter; label: string }> = [
  { id: "ALL", label: "All partners" },
  { id: "99_STORE", label: "99-Store" },
  { id: "EAT_RIGHT", label: "EatRight bowls" },
  { id: "INSTAMART", label: "Instamart Night-Drop" },
];

export function PartnerFeed() {
  const {
    foodCart,
    instamartCart,
    addFoodItem,
    decFoodItem,
    addInstamartItem,
    decInstamartItem,
    cartCount,
    cartPricing,
    setCartOpen,
  } = usePulse();
  const { pushToast } = useToast();
  const [filter, setFilter] = useState<FeedFilter>("ALL");

  const filteredFood = useMemo(() => {
    if (filter === "INSTAMART") return [];
    if (filter === "ALL") return FOOD_CATALOG;
    return FOOD_CATALOG.filter((item) => item.tags.includes(filter));
  }, [filter]);

  const filteredInstamart = useMemo(() => {
    if (filter === "ALL" || filter === "INSTAMART") return INSTAMART_CATALOG;
    return [];
  }, [filter]);

  const foodQty = (itemId: string) => foodCart.find((e) => e.item.itemId === itemId)?.quantity ?? 0;
  const skuQty = (skuId: string) => instamartCart.find((e) => e.sku.skuId === skuId)?.quantity ?? 0;

  return (
    <section id="wave-partner-feed" aria-label="Wave partner feed" className="scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-brand-charcoal">
            Wave partner feed
          </h2>
          <p className="mt-0.5 text-sm text-[#4A4A58]">
            Clustered kitchens within 2 km + Instamart Night-Drop in one thermal bag.
          </p>
        </div>

        {/* Sticky-ready mini cart pill when items added */}
        {cartCount > 0 ? (
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-brand-charcoal px-4 py-2 text-xs font-bold text-white shadow-card hover:bg-brand-charcoal-soft"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
            <span className="tabular-nums">
              {cartCount} item{cartCount > 1 ? "s" : ""} · {formatInr(cartPricing.totalPayableInr, { alwaysShowDecimals: true })}
            </span>
          </button>
        ) : null}
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter wave partner catalog"
        className="mt-4 flex flex-wrap gap-2"
      >
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] rounded-full border px-4 py-2 text-xs font-bold transition-colors ${
                active
                  ? "border-brand-charcoal bg-brand-charcoal text-white"
                  : "border-line bg-surface text-[#3D3D4A] hover:border-[#B5B5C6]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Live Instamart Rs 99 Min-Cart Progress Indicator */}
      {cartPricing.instamartSubtotalInr > 0 && !cartPricing.instamartMinCartSatisfied ? (
        <div
          role="status"
          className="mt-4 rounded-2xl border border-[#FC8019]/50 bg-brand-orange-soft p-3.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2 font-bold text-brand-charcoal">
            <span>
              Add {formatInr(cartPricing.instamartShortfallInr)} more from Instamart for free wave piggyback
            </span>
            <span className="tabular-nums">
              {formatInr(cartPricing.instamartSubtotalInr)}/{formatInr(PRICING_RULES.INSTAMART_MIN_CART_INR)}
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
            <div
              className="h-full rounded-full bg-brand-orange transition-all"
              style={{
                width: `${Math.min(
                  100,
                  (cartPricing.instamartSubtotalInr / PRICING_RULES.INSTAMART_MIN_CART_INR) * 100
                )}%`,
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Food Partners Grid (99-Store & EatRight Bowls) */}
      {filteredFood.length > 0 ? (
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredFood.map((item) => {
            const qty = foodQty(item.itemId);
            return (
              <article
                key={item.itemId}
                className="flex flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-card"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-canvas">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    {item.is99Store ? (
                      <span className="rounded-full bg-brand-orange px-2.5 py-1 text-[11px] font-extrabold text-brand-charcoal">
                        99-Store
                      </span>
                    ) : null}
                    {item.eatRightScore >= 85 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-charcoal/90 px-2.5 py-1 text-[11px] font-bold text-white">
                        <ShieldCheck className="h-3 w-3 text-[#4CE09B]" aria-hidden="true" />
                        EatRight {item.eatRightScore}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          aria-label={item.isVeg ? "Vegetarian" : "Non-vegetarian"}
                          className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${
                            item.isVeg ? "border-status-green" : "border-status-red"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              item.isVeg ? "bg-status-green" : "bg-status-red"
                            }`}
                          />
                        </span>
                        <span className="truncate text-xs font-semibold text-[#4A4A58]">
                          {item.restaurantName}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-extrabold leading-snug text-brand-charcoal">
                        {item.name}
                      </h3>
                    </div>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#4A4A58]">
                    {item.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#3D3D4A] tabular-nums">
                    <span className="rounded-lg bg-status-green-soft px-2 py-1 text-status-green">
                      {item.proteinG}g protein
                    </span>
                    <span className="rounded-lg bg-canvas px-2 py-1">{item.calories} kcal</span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-canvas px-2 py-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {item.prepTimeMinutes}m prep
                    </span>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                    <div>
                      <span className="block text-lg font-extrabold tabular-nums text-brand-charcoal">
                        {formatInr(item.priceInr)}
                      </span>
                      <span className="block text-[11px] font-semibold text-status-green">
                        +₹10 DineCash in wave
                      </span>
                    </div>

                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          addFoodItem(item);
                          pushToast(`Added ${item.name} to wave cart.`, "success");
                        }}
                        className="inline-flex min-h-[42px] min-w-[84px] items-center justify-center gap-1 rounded-xl bg-brand-orange px-4 text-sm font-extrabold text-brand-charcoal transition-opacity hover:opacity-95"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    ) : (
                      <div className="inline-flex min-h-[42px] items-center rounded-xl border border-brand-charcoal bg-brand-charcoal text-white">
                        <button
                          type="button"
                          onClick={() => decFoodItem(item.itemId)}
                          aria-label={`Remove one ${item.name}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-l-xl hover:bg-white/10"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <span className="min-w-[24px] text-center text-sm font-extrabold tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => addFoodItem(item)}
                          aria-label={`Add one more ${item.name}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-r-xl hover:bg-white/10"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      {/* Instamart Night-Drop Section */}
      {filteredInstamart.length > 0 ? (
        <div className="mt-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-brand-orange-ink" aria-hidden="true" />
              <h3 className="text-base font-extrabold text-brand-charcoal">
                Instamart Night-Drop bundles
              </h3>
            </div>
            <span className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-bold text-[#3D3D4A]">
              ₹99 min cart · ₹0 extra wave delivery
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredInstamart.map((sku) => {
              const qty = skuQty(sku.skuId);
              return (
                <article
                  key={sku.skuId}
                  className="flex gap-3.5 rounded-2xl border border-line bg-surface p-3.5 shadow-card"
                >
                  <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-canvas">
                    <img
                      src={sku.imageUrl}
                      alt={sku.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                    {sku.isBundle ? (
                      <span className="absolute bottom-1 left-1 rounded-md bg-brand-charcoal/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        Bundle
                      </span>
                    ) : null}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-brand-orange-ink">
                        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{sku.packSize}</span>
                      </div>
                      <h4 className="mt-0.5 text-sm font-extrabold leading-snug text-brand-charcoal">
                        {sku.name}
                      </h4>
                      {sku.bundleSummary ? (
                        <p className="mt-0.5 text-[11px] font-medium text-status-green">
                          {sku.bundleSummary}
                        </p>
                      ) : sku.priceInr < PRICING_RULES.INSTAMART_MIN_CART_INR ? (
                        <p className="mt-0.5 text-[11px] font-medium text-[#4A4A58]">
                          Pair with another SKU for ₹99 min
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 tabular-nums">
                        <span className="text-sm font-extrabold text-brand-charcoal">
                          {formatInr(sku.priceInr)}
                        </span>
                        {sku.mrpInr > sku.priceInr ? (
                          <span className="text-[11px] text-[#666678] line-through">
                            {formatInr(sku.mrpInr)}
                          </span>
                        ) : null}
                      </div>

                      {qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            addInstamartItem(sku);
                            pushToast(`Added ${sku.name} to Night-Drop.`, "success");
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-brand-orange-ink/40 bg-brand-orange-soft px-3 text-xs font-extrabold text-brand-orange-ink hover:bg-brand-orange hover:text-brand-charcoal"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Add</span>
                        </button>
                      ) : (
                        <div className="inline-flex min-h-[36px] items-center rounded-xl bg-brand-charcoal text-white">
                          <button
                            type="button"
                            onClick={() => decInstamartItem(sku.skuId)}
                            aria-label={`Remove one ${sku.name}`}
                            className="inline-flex h-9 w-8 items-center justify-center rounded-l-xl hover:bg-white/10"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-[20px] text-center text-xs font-extrabold tabular-nums">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => addInstamartItem(sku)}
                            aria-label={`Add one more ${sku.name}`}
                            className="inline-flex h-9 w-8 items-center justify-center rounded-r-xl hover:bg-white/10"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
