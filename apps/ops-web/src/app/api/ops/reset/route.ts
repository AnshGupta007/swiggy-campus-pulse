import { NextResponse } from "next/server";
import { resetOpsStore } from "@/lib/ops-store";

export const dynamic = "force-dynamic";

export async function POST() {
  const payload = resetOpsStore();
  return NextResponse.json(payload, { status: 200 });
}
