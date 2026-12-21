import { NextResponse } from "next/server";
import { verifyRiderQr } from "@/lib/ops-store";
import { VerifyQrBodySchema } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_JSON",
          message: "Malformed JSON request body",
        },
      },
      { status: 400 }
    );
  }

  const parsed = VerifyQrBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid QR verification request",
          details: parsed.error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  const result = verifyRiderQr(parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      {
        error: {
          code: result.code,
          message: result.message,
        },
      },
      { status: result.statusCode }
    );
  }

  return NextResponse.json(result.data, { status: 200 });
}
