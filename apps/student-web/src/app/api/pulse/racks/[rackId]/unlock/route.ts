import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerMode, getUpstreamUrls, safeFetchUpstreamJson } from "@/lib/env";
import { deriveMockCubbyOtp } from "@/lib/fixtures";

const UnlockSchema = z
  .object({
    cubbyId: z.string().min(1),
    waveId: z.string().optional(),
    studentId: z.string().optional(),
    otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits").optional(),
    qrSealToken: z.string().min(1).optional(),
  })
  .refine((v) => Boolean(v.otp || v.qrSealToken), {
    message: "Provide an OTP or QR seal token",
  });

export async function POST(
  req: Request,
  context: { params: Promise<{ rackId: string }> }
) {
  const { rackId } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = UnlockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid unlock payload" },
      { status: 400 }
    );
  }

  const mode = getServerMode();
  if (mode === "live") {
    const { waveEngineUrl } = getUpstreamUrls();
    const upstream = await safeFetchUpstreamJson<{ unlockedAt?: string }>(
      `${waveEngineUrl}/racks/${encodeURIComponent(rackId)}/unlock`,
      {
        method: "POST",
        body: JSON.stringify(parsed.data),
      }
    );
    if (!upstream.ok) {
      const status = upstream.kind === "http" ? upstream.status : 503;
      const message =
        upstream.kind === "http" ? upstream.message : "Wave engine is temporarily unavailable.";
      return NextResponse.json({ ok: false, source: "live", message }, { status });
    }
    return NextResponse.json({
      ok: true,
      source: "live",
      rackId,
      cubbyId: parsed.data.cubbyId,
      unlockedAt: upstream.data.unlockedAt ?? new Date().toISOString(),
    });
  }

  // Mock mode: validate deterministic per-cubby OTP or seal token.
  const expectedOtp = deriveMockCubbyOtp(rackId, parsed.data.cubbyId);
  if (parsed.data.otp && parsed.data.otp !== expectedOtp) {
    return NextResponse.json(
      { ok: false, message: `Invalid OTP for cubby #${parsed.data.cubbyId}.` },
      { status: 403 }
    );
  }

  const expectedSealPrefix = `SEAL-${rackId}-${parsed.data.cubbyId}`;
  if (
    parsed.data.qrSealToken &&
    !parsed.data.qrSealToken.startsWith(expectedSealPrefix)
  ) {
    return NextResponse.json(
      { ok: false, message: `QR seal token does not match cubby #${parsed.data.cubbyId}.` },
      { status: 403 }
    );
  }

  return NextResponse.json({
    ok: true,
    source: "mock",
    rackId,
    cubbyId: parsed.data.cubbyId,
    unlockedAt: new Date().toISOString(),
  });
}
