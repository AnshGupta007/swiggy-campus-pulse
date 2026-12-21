import { NextResponse } from "next/server";
import { bootstrapOps } from "@/lib/ops-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const siteId = searchParams.get("siteId") ?? undefined;
  const payload = await bootstrapOps(siteId);
  return NextResponse.json(payload, { status: 200 });
}
