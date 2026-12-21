import { NextResponse } from "next/server";
import { toggleSponsorSlot } from "@/lib/ops-store";
import { SponsorSlotToggleBodySchema } from "@/lib/types";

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

  const parsed = SponsorSlotToggleBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid 3P sponsor slot payload",
          details: parsed.error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  const result = toggleSponsorSlot(parsed.data);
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

  return NextResponse.json(
    {
      sponsorCapex: result.data,
      connectionStatus: result.connectionStatus,
    },
    { status: 200 }
  );
}
