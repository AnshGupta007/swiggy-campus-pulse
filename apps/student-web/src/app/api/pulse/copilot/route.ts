import { NextResponse } from "next/server";
import { z } from "zod";
import type { CopilotMessage, McpToolTrace } from "@/lib/contracts";
import { getServerMode, getUpstreamUrls, safeFetchUpstreamJson } from "@/lib/env";

const CopilotRequestSchema = z.object({
  prompt: z.string().min(3).max(600),
  siteId: z.string().min(1),
  waveId: z.string().min(1),
  dineCashBalanceInr: z.number().nonnegative().default(70),
});

function planMockMcpReply(input: z.infer<typeof CopilotRequestSchema>): CopilotMessage {
  const lower = input.prompt.toLowerCase();
  const stamp = new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const idBase = `TR-${Date.now()}`;

  if (lower.includes("dineout") || lower.includes("scene") || lower.includes("weekend") || lower.includes("dinecash")) {
    const traces: McpToolTrace[] = [
      {
        traceId: `${idBase}-1`,
        server: "dineout",
        toolName: "search_restaurants_dineout",
        status: "OK",
        latencyMs: 132,
        args: { nearCampus: input.siteId, maxDineCashInr: input.dineCashBalanceInr },
        resultPreview: { matches: 3, topDeal: "Third Wave Coffee · Flat ₹150 off (30 DineCash)" },
      },
      {
        traceId: `${idBase}-2`,
        server: "scenes",
        toolName: "discover_events",
        status: "OK",
        latencyMs: 149,
        args: { weekend: true, audience: "student", maxCostInr: input.dineCashBalanceInr },
        resultPreview: { events: 3, highlight: "Indie Rooftop Acoustic Night (Sat 7:30 PM)" },
      },
    ];
    return {
      id: `MSG-${Date.now()}-A`,
      role: "assistant",
      timestampLabel: stamp,
      mode: "mock",
      content: `With ₹${input.dineCashBalanceInr} DineCash, you can unlock Third Wave Coffee (Flat ₹150 off for ₹30 DineCash) on Dineout or the Indie Rooftop Acoustic Night (₹50 DineCash) on Scenes. Head to Campus Arena for 1-tap voucher redemption.`,
      toolTraces: traces,
      suggestedAction: { label: "Redeem in Campus Arena", href: "/arena" },
    };
  }

  if (lower.includes("fallback") || lower.includes("3.0x") || lower.includes("batch") || lower.includes("gate")) {
    const traces: McpToolTrace[] = [
      {
        traceId: `${idBase}-1`,
        server: "food",
        toolName: "search_menu",
        status: "OK",
        latencyMs: 104,
        args: { waveId: input.waveId, clusterRadiusKm: 2.0 },
        resultPreview: { ordersLocked: 4, minBatchGate: 3, targetBatch: 4.5, gateStatus: "CLEARED" },
      },
      {
        traceId: `${idBase}-2`,
        server: "im",
        toolName: "update_cart",
        status: "OK",
        latencyMs: 88,
        args: { checkThresholdInr: 99, waveId: input.waveId },
        resultPreview: { fallbackTriggered: false, deliveryFeeInr: 0, packagingFeeInr: 0 },
      },
    ];
    return {
      id: `MSG-${Date.now()}-A`,
      role: "assistant",
      timestampLabel: stamp,
      mode: "mock",
      content:
        "Good news — the 11:30 PM Block B Wave has 4 orders locked, clearing the hard 3.0x Auto-Fallback Gate! Delivery stays ₹0 and packaging stays ₹0 with thermal drop into Gate Rack B1 (Cubby #4B).",
      toolTraces: traces,
      suggestedAction: { label: "Inspect thermal rack pass", href: `/pickup/${input.waveId}` },
    };
  }

  if (lower.includes("cold brew") || lower.includes("protein bar") || lower.includes("instamart") || lower.includes("200")) {
    const traces: McpToolTrace[] = [
      {
        traceId: `${idBase}-1`,
        server: "im",
        toolName: "search_products",
        status: "OK",
        latencyMs: 92,
        args: { query: "cold brew protein bar", maxTotalInr: 200 },
        resultPreview: { items: ["Sleepy Owl Cold Brew ₹99", "Whole Truth Protein Bar ₹99"] },
      },
      {
        traceId: `${idBase}-2`,
        server: "im",
        toolName: "update_cart",
        status: "OK",
        latencyMs: 111,
        args: { skuIds: ["IM-001", "IM-004"], subtotalInr: 198 },
        resultPreview: { minCartSatisfied: true, piggybackWave: input.waveId, extraDeliveryFeeInr: 0 },
      },
    ];
    return {
      id: `MSG-${Date.now()}-A`,
      role: "assistant",
      timestampLabel: stamp,
      mode: "mock",
      content:
        "Added Sleepy Owl Cold Brew (₹99) + Whole Truth Double Cocoa Protein Bar (₹99) = ₹198. That clears the ₹99 Instamart minimum cart and piggybacks onto your 11:30 PM Block B thermal drop for ₹0 extra delivery!",
      toolTraces: traces,
      suggestedAction: { label: "Open Home feed", href: "/" },
    };
  }

  const traces: McpToolTrace[] = [
    {
      traceId: `${idBase}-1`,
      server: "food",
      toolName: "search_menu",
      status: "OK",
      latencyMs: 115,
      args: { query: input.prompt, siteId: input.siteId, clusterRadiusKm: 2.0 },
      resultPreview: { partners: ["EatRight Bowl Co.", "99 Express Tiffins"], maxDistanceKm: 0.4 },
    },
    {
      traceId: `${idBase}-2`,
      server: "food",
      toolName: "update_food_cart",
      status: "OK",
      latencyMs: 138,
      args: { waveId: input.waveId, itemsCount: 3, campusFeeInr: 5 },
      resultPreview: { deliveryFeeInr: 0, packagingFeeInr: 0, dineCashEarnedInr: 10 },
    },
    {
      traceId: `${idBase}-3`,
      server: "im",
      toolName: "update_cart",
      status: "OK",
      latencyMs: 97,
      args: { skuId: "IM-001", quantity: 1, minCartInr: 99 },
      resultPreview: { minCartSatisfied: true, combinedWaveDrop: true },
    },
  ];

  return {
    id: `MSG-${Date.now()}-A`,
    role: "assistant",
    timestampLabel: stamp,
    mode: "mock",
    content:
      "Done! Clustered two Gate East Market kitchens (< 0.4 km apart) and paired an Instamart Night-Drop SKU so your squad keeps ₹0 delivery & ₹0 packaging. Review the transparent bill comparison and tap Mark UPI paid in your Squad Split ledger.",
    toolTraces: traces,
    suggestedAction: { label: "Check Gate Rack #4B", href: `/pickup/${input.waveId}` },
  };
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = CopilotRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Prompt must be at least 3 characters." }, { status: 400 });
  }

  const mode = getServerMode();
  if (mode === "live") {
    const { mcpOrchUrl } = getUpstreamUrls();
    const upstream = await safeFetchUpstreamJson<{
      intent?: string;
      checkout?: { totalPayableInr?: number };
      budgetSummary?: { netPerHeadInr?: number; dineCashRedeemedInr?: number };
      parallelExecution?: { executedServers?: string[]; wallTimeMs?: number };
      wave?: { waveId?: string };
    }>(`${mcpOrchUrl}/copilot/prompt`, {
      method: "POST",
      body: JSON.stringify({
        prompt: parsed.data.prompt,
        applyMessSkipCredits: true,
      }),
    });

    if (!upstream.ok) {
      const status = upstream.kind === "http" ? upstream.status : 503;
      const message =
        upstream.kind === "http" ? upstream.message : "MCP Orchestrator is temporarily unavailable.";
      return NextResponse.json({ ok: false, source: "live", message }, { status });
    }

    const data = upstream.data;
    const summaryText =
      data.intent === "WEEKEND_OUTING"
        ? `Planned weekend outing via Scenes + Dineout in ${data.parallelExecution?.wallTimeMs ?? 0}ms. Net per head: ₹${data.budgetSummary?.netPerHeadInr ?? 0} (DineCash redeemed: ₹${data.budgetSummary?.dineCashRedeemedInr ?? 0}).`
        : `Orchestrated wave combo via ${(data.parallelExecution?.executedServers ?? ["food", "im"]).join(" + ")} in ${data.parallelExecution?.wallTimeMs ?? 0}ms. Total payable: ₹${data.checkout?.totalPayableInr ?? 0}.`;

    return NextResponse.json({
      ok: true,
      source: "live",
      reply: {
        id: `MSG-${Date.now()}-L`,
        role: "assistant",
        content: summaryText,
        timestampLabel: new Date().toLocaleTimeString("en-IN", {
          hour: "numeric",
          minute: "2-digit",
        }),
        mode: "live",
        toolTraces: [],
      } satisfies CopilotMessage,
    });
  }

  return NextResponse.json({
    ok: true,
    source: "mock",
    reply: planMockMcpReply(parsed.data),
  });
}
