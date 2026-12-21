import { NextResponse } from "next/server";
import { z } from "zod";
import { PRICING_RULES } from "@/lib/contracts";
import { getServerMode, getUpstreamUrls, safeFetchUpstreamJson } from "@/lib/env";
import { calculateWaveCartPricing } from "@/lib/pricing";

const JoinSchema = z.object({
  waveId: z.string().min(1),
  siteId: z.string().min(1),
  windowTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  studentId: z.string().min(1),
  restaurantId: z.string().min(1).optional(),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        name: z.string().min(1),
        quantity: z.number().int().positive(),
        unitPriceInr: z.number().positive(),
      })
    )
    .optional(),
  instamartItems: z
    .array(
      z.object({
        skuId: z.string().min(1),
        quantity: z.number().int().positive(),
      })
    )
    .optional(),
  foodSubtotalInr: z.number().nonnegative(),
  instamartSubtotalInr: z.number().nonnegative().default(0),
  applyMessCreditInr: z.number().nonnegative().default(0),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = JoinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Invalid wave join payload" }, { status: 400 });
  }

  const pricing = calculateWaveCartPricing({
    foodSubtotalInr: parsed.data.foodSubtotalInr,
    instamartSubtotalInr: parsed.data.instamartSubtotalInr,
    mode: "WAVE",
    messCreditAppliedInr: parsed.data.applyMessCreditInr,
  });

  if (!pricing.instamartMinCartSatisfied) {
    return NextResponse.json(
      {
        ok: false,
        message: `Instamart Night-Drop requires at least ₹${PRICING_RULES.INSTAMART_MIN_CART_INR}.`,
      },
      { status: 400 }
    );
  }

  const mode = getServerMode();
  if (mode === "live") {
    const { waveEngineUrl } = getUpstreamUrls();
    const livePayload = {
      siteId: parsed.data.siteId,
      windowTime: parsed.data.windowTime ?? "20:30",
      studentId: parsed.data.studentId,
      restaurantId: parsed.data.restaurantId ?? "REST-EATRIGHT-01",
      items: parsed.data.items ?? [],
      instamartItems: parsed.data.instamartItems ?? [],
      applyMessCreditInr: parsed.data.applyMessCreditInr,
    };

    const upstream = await safeFetchUpstreamJson<{
      wave?: { waveId?: string; cubbyAssignments?: Record<string, string> };
      order?: { orderId?: string; pricing?: { dineCashEarnedInr?: number } };
    }>(`${waveEngineUrl}/waves/join`, {
      method: "POST",
      body: JSON.stringify(livePayload),
    });

    if (!upstream.ok) {
      const status = upstream.kind === "http" ? upstream.status : 503;
      const message =
        upstream.kind === "http" ? upstream.message : "Wave engine is temporarily unavailable.";
      return NextResponse.json({ ok: false, source: "live", message }, { status });
    }

    const orderId = upstream.data.order?.orderId;
    const cubbyId = orderId ? upstream.data.wave?.cubbyAssignments?.[orderId] ?? null : null;
    return NextResponse.json({
      ok: true,
      source: "live",
      waveId: upstream.data.wave?.waveId ?? parsed.data.waveId,
      cubbyId,
      pricing: upstream.data.order?.pricing ?? pricing,
      dineCashEarnedInr: upstream.data.order?.pricing?.dineCashEarnedInr ?? pricing.dineCashEarnedInr,
      upstream: upstream.data,
    });
  }

  return NextResponse.json({
    ok: true,
    source: "mock",
    waveId: parsed.data.waveId,
    pricing,
    dineCashEarnedInr: pricing.dineCashEarnedInr,
    cubbyId: "4B",
  });
}
