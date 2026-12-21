import { NextResponse } from "next/server";
import { z } from "zod";
import { DINECASH_OFFERS } from "@/lib/fixtures";
import { redeemOfferServerSide } from "@/lib/server-ledger";

const RedeemSchema = z.object({
  offerId: z.string().min(1),
  studentId: z.string().min(1),
  idempotencyKey: z.string().min(1).optional(),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = RedeemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Invalid redemption payload" }, { status: 400 });
  }

  const offer = DINECASH_OFFERS.find((o) => o.offerId === parsed.data.offerId);
  if (!offer) {
    return NextResponse.json({ ok: false, message: "Offer not found" }, { status: 404 });
  }

  const result = redeemOfferServerSide({
    studentId: parsed.data.studentId,
    offer,
    idempotencyKey: parsed.data.idempotencyKey ?? req.headers.get("x-idempotency-key") ?? undefined,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: result.status });
  }

  return NextResponse.json({
    ok: true,
    source: "server-ledger",
    voucher: result.voucher,
    balanceInr: result.balanceInr,
    idempotentReplay: result.idempotentReplay,
  });
}
