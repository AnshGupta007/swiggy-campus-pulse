import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerMode, getUpstreamUrls, safeFetchUpstreamJson } from "@/lib/env";

const PaySchema = z.object({
  splitId: z.string().min(1),
  userId: z.string().min(1),
  upiStatus: z.enum(["PENDING", "PAID"]),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = PaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Invalid split update payload" }, { status: 400 });
  }

  const mode = getServerMode();
  if (mode === "live") {
    const { mcpOrchUrl } = getUpstreamUrls();
    const upstream = await safeFetchUpstreamJson<Record<string, unknown>>(
      `${mcpOrchUrl}/splits/${encodeURIComponent(parsed.data.splitId)}/pay`,
      {
        method: "POST",
        body: JSON.stringify({
          userId: parsed.data.userId,
          method: "UPI_INTENT",
        }),
      }
    );
    if (!upstream.ok) {
      const status = upstream.kind === "http" ? upstream.status : 503;
      const message =
        upstream.kind === "http" ? upstream.message : "MCP Orchestrator is temporarily unavailable.";
      return NextResponse.json({ ok: false, source: "live", message }, { status });
    }
    return NextResponse.json({ ok: true, source: "live", ...parsed.data, upstream: upstream.data });
  }

  return NextResponse.json({
    ok: true,
    source: "mock",
    ...parsed.data,
  });
}
