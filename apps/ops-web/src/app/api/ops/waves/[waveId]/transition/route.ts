import { NextResponse } from "next/server";
import { transitionWave } from "@/lib/ops-store";
import { TransitionWaveBodySchema } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ waveId: string }> }
) {
  const { waveId } = await context.params;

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

  const parsed = TransitionWaveBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid wave transition payload",
          details: parsed.error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  const result = await transitionWave(waveId, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      {
        error: {
          code: result.code,
          message: result.message,
          ...(result.details !== undefined ? { details: result.details } : {}),
        },
      },
      { status: result.statusCode }
    );
  }

  return NextResponse.json(
    {
      wave: result.data,
      connectionStatus: result.connectionStatus,
      fallbackReason: result.fallbackReason,
    },
    { status: 200 }
  );
}
