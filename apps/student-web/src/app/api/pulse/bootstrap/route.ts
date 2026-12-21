import { NextResponse } from "next/server";
import { getServerMode, getUpstreamUrls, safeFetchUpstreamJson } from "@/lib/env";
import {
  CAMPUS_SITES,
  DINECASH_OFFERS,
  FOOD_CATALOG,
  HOSTEL_LEADERBOARD,
  INITIAL_WAVE_ORDERS,
  INSTAMART_CATALOG,
  STUDENT_LEADERBOARD,
} from "@/lib/fixtures";
import type { CampusSite } from "@/lib/contracts";

export async function GET() {
  const mode = getServerMode();

  if (mode === "live") {
    const { waveEngineUrl } = getUpstreamUrls();
    const liveSites = await safeFetchUpstreamJson<{ sites: CampusSite[] }>(`${waveEngineUrl}/sites`);
    if (liveSites.ok && Array.isArray(liveSites.data.sites)) {
      return NextResponse.json({
        source: "live",
        mode: "live",
        sites: liveSites.data.sites,
        waves: INITIAL_WAVE_ORDERS,
        foodCatalog: FOOD_CATALOG,
        instamartCatalog: INSTAMART_CATALOG,
        hostelLeaderboard: HOSTEL_LEADERBOARD,
        studentLeaderboard: STUDENT_LEADERBOARD,
        offers: DINECASH_OFFERS,
      });
    }
    return NextResponse.json({
      source: "mock-fallback",
      mode: "live",
      fallbackReason: liveSites.ok ? "empty" : liveSites.kind === "network" ? liveSites.reason : liveSites.message,
      sites: CAMPUS_SITES,
      waves: INITIAL_WAVE_ORDERS,
      foodCatalog: FOOD_CATALOG,
      instamartCatalog: INSTAMART_CATALOG,
      hostelLeaderboard: HOSTEL_LEADERBOARD,
      studentLeaderboard: STUDENT_LEADERBOARD,
      offers: DINECASH_OFFERS,
    });
  }

  return NextResponse.json({
    source: "mock",
    mode: "mock",
    sites: CAMPUS_SITES,
    waves: INITIAL_WAVE_ORDERS,
    foodCatalog: FOOD_CATALOG,
    instamartCatalog: INSTAMART_CATALOG,
    hostelLeaderboard: HOSTEL_LEADERBOARD,
    studentLeaderboard: STUDENT_LEADERBOARD,
    offers: DINECASH_OFFERS,
  });
}
