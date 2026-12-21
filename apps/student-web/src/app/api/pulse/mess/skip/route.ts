import { NextResponse } from "next/server";
import { z } from "zod";
import { PRICING_RULES, type MessSkipCredit } from "@/lib/contracts";
import { getServerMode, getUpstreamUrls, safeFetchUpstreamJson } from "@/lib/env";
import { CAMPUS_SITES } from "@/lib/fixtures";

const MEAL_START_HOURS_IST: Record<"BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER", string> = {
  BREAKFAST: "08:00",
  LUNCH: "12:30",
  SNACKS: "17:00",
  DINNER: "20:00",
};

const MessSkipInputSchema = z.object({
  studentId: z.string().min(1),
  hostelId: z.string().min(1),
  mealSlot: z.enum(["BREAKFAST", "LUNCH", "SNACKS", "DINNER"]),
  mealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function computeIstMealStart(mealSlot: "BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER", mealDate?: string): Date {
  const now = new Date();
  const istOffsetMs = 330 * 60 * 1000;
  const shifted = new Date(now.getTime() + istOffsetMs);
  const dateStr =
    mealDate ??
    `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(
      shifted.getUTCDate()
    ).padStart(2, "0")}`;
  const candidate = new Date(`${dateStr}T${MEAL_START_HOURS_IST[mealSlot]}:00.000+05:30`);
  if (!mealDate && candidate.getTime() <= now.getTime()) {
    // Next day's occurrence for that meal slot if today's already passed
    return new Date(candidate.getTime() + 24 * 60 * 60 * 1000);
  }
  return candidate;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = MessSkipInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Invalid mess-skip request" }, { status: 400 });
  }

  const site = CAMPUS_SITES.find((s) => s.siteId === parsed.data.hostelId);
  if (!site) {
    return NextResponse.json(
      { ok: false, message: `Hostel site '${parsed.data.hostelId}' was not found.` },
      { status: 404 }
    );
  }
  if (site.type !== "HOSTEL") {
    return NextResponse.json(
      { ok: false, message: "Mess-Skip credits apply only to residential hostels." },
      { status: 400 }
    );
  }

  const mode = getServerMode();
  if (mode === "live") {
    const { waveEngineUrl } = getUpstreamUrls();
    const upstream = await safeFetchUpstreamJson<{ credit?: MessSkipCredit }>(
      `${waveEngineUrl}/mess/skip`,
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
    if (!upstream.data.credit) {
      return NextResponse.json(
        { ok: false, source: "live", message: "Upstream did not return a Mess-Skip credit." },
        { status: 502 }
      );
    }
    return NextResponse.json({
      ok: true,
      source: "live",
      credit: upstream.data.credit,
    });
  }

  // Mock mode: compute dynamic 2-hour cutoff against actual current time in IST.
  const mealStartsAt = computeIstMealStart(parsed.data.mealSlot, parsed.data.mealDate);
  const twoHoursMs = PRICING_RULES.MESS_SKIP_CUTOFF_HOURS * 60 * 60 * 1000;
  if (mealStartsAt.getTime() - Date.now() < twoHoursMs) {
    return NextResponse.json(
      { ok: false, message: "Less than 2 hours remaining before this meal slot." },
      { status: 422 }
    );
  }

  const credit: MessSkipCredit = {
    studentId: parsed.data.studentId,
    hostelId: parsed.data.hostelId,
    mealSlot: parsed.data.mealSlot,
    skippedAt: new Date().toISOString(),
    messSavedInr: PRICING_RULES.MESS_SKIP_SAVED_INR,
    contractorGainInr: PRICING_RULES.MESS_SKIP_CONTRACTOR_GAIN_INR,
    studentCreditInr: PRICING_RULES.MESS_SKIP_STUDENT_CREDIT_INR,
    status: "CREDITED",
  };

  return NextResponse.json({
    ok: true,
    source: "mock",
    credit,
  });
}
