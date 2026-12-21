import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { ZodError, z } from "zod";
import { WaveEngineClient } from "./clients/wave-engine.js";
import type { McpOrchConfig } from "./config.js";
import { OrchError, assertNoRawVpa } from "./errors.js";
import { SwiggyMcpAdapter } from "./mcp/adapter.js";
import { SWIGGY_MCP_CATALOG } from "./mcp/catalog.js";
import { OAuthPkceManager } from "./mcp/oauth-pkce.js";
import { CartSyncLockManager } from "./services/cart-lock.js";
import { AgenticIntentRouter } from "./services/intent-router.js";
import { SquadSplitService } from "./services/split-service.js";

const CopilotPromptSchema = z.object({
  prompt: z.string().min(3),
  squadMembers: z
    .array(
      z.object({
        userId: z.string().min(1),
        name: z.string().min(1),
        dineCashBalanceInr: z.number().nonnegative().optional(),
      })
    )
    .optional(),
  applyMessSkipCredits: z.boolean().optional(),
  guestCount: z.number().int().positive().max(20).optional(),
  cartId: z.string().min(1).optional(),
});

const PkceCallbackSchema = z.object({
  state: z.string().min(1),
  code: z.string().min(1),
});

const WeekendConfirmSchema = z.object({
  restaurantId: z.string().min(1),
  slotId: z.string().min(1),
  itemId: z.string().min(1).optional(),
  reservationTime: z.string().min(1),
  guestCount: z.number().int().positive().max(20),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const ImCartUpdateSchema = z.object({
  addressId: z.string().min(1).default("ADDR-RACK-B-01"),
  lockId: z.string().min(1).optional(),
  source: z.enum(["MCP_ORCH", "MOBILE_APP", "WEB_APP"]).optional(),
  items: z.array(
    z.object({
      spinId: z.string().min(1),
      skuId: z.string().min(1),
      quantity: z.number().int().positive(),
    })
  ),
});

const ReleaseLockSchema = z.object({
  lockId: z.string().min(1),
});

export interface McpOrchApp {
  server: Server;
  config: McpOrchConfig;
  oauth: OAuthPkceManager;
  mcp: SwiggyMcpAdapter;
  waveEngine: WaveEngineClient;
  cartLocks: CartSyncLockManager;
  intentRouter: AgenticIntentRouter;
  splitService: SquadSplitService;
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  body: unknown,
  corsOrigin: string
): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "access-control-allow-origin": corsOrigin,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers":
      "content-type,authorization,x-cart-lock-id,x-client-source,x-idempotency-key",
  });
  res.end(payload);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const maxBytes = 1024 * 1024;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new OrchError(413, "PAYLOAD_TOO_LARGE", "Request body exceeds 1 MB limit.");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new OrchError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
}

export function createMcpOrchApp(config: McpOrchConfig): McpOrchApp {
  const startedAt = Date.now();
  const oauth = new OAuthPkceManager(config.oauth);
  const mcp = new SwiggyMcpAdapter(config, oauth);
  const waveEngine = new WaveEngineClient(config.waveEngineUrl, config.waveEngineTimeoutMs);
  const cartLocks = new CartSyncLockManager(config.cartLockTtlMs);
  const intentRouter = new AgenticIntentRouter(mcp, waveEngine, cartLocks);
  const splitService = new SquadSplitService(mcp, cartLocks, waveEngine, intentRouter);

  const safeDecode = (segment: string): string => {
    try {
      return decodeURIComponent(segment);
    } catch {
      throw new OrchError(400, "INVALID_PATH_PARAM", "Malformed URL encoding in path parameter.");
    }
  };

  const server = createServer(async (req, res) => {
    const method = (req.method ?? "GET").toUpperCase();

    if (method === "OPTIONS") {
      res.writeHead(204, {
        "access-control-allow-origin": config.corsOrigin,
        "access-control-allow-methods": "GET,POST,OPTIONS",
        "access-control-allow-headers":
          "content-type,authorization,x-cart-lock-id,x-client-source,x-idempotency-key",
      });
      res.end();
      return;
    }

    try {
      let url: URL;
      try {
        url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
      } catch {
        throw new OrchError(400, "INVALID_REQUEST_URL", "Malformed request URL or Host header.");
      }
      const pathname = url.pathname.replace(/\/+$/, "") || "/";
      // -------------------------------------------------------------------
      // Health & Catalog
      // -------------------------------------------------------------------
      if (method === "GET" && pathname === "/health") {
        const waveOnline = await waveEngine.isReachable();
        sendJson(
          res,
          200,
          {
            status: "ok",
            service: "@campus-pulse/mcp-orch",
            version: "0.1.0",
            mode: config.mode,
            port: config.port,
            uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
            waveEngine: {
              url: config.waveEngineUrl,
              status: waveOnline ? "online" : "mock-fallback",
            },
            mcpServers: Object.values(SWIGGY_MCP_CATALOG).map((entry) => ({
              server: entry.server,
              url: config.mcpUrls[entry.server],
              upstreamToolCount: entry.upstreamToolCount,
              orchestratedToolCount: entry.orchestratedTools.length,
            })),
            oauth: oauth.getPublicStatus(),
            timestamp: new Date().toISOString(),
          },
          config.corsOrigin
        );
        return;
      }

      if (method === "GET" && pathname === "/mcp/tools") {
        sendJson(
          res,
          200,
          {
            mode: config.mode,
            oauth: oauth.getPublicStatus(),
            servers: Object.values(SWIGGY_MCP_CATALOG).map((entry) => ({
              ...entry,
              configuredUrl: config.mcpUrls[entry.server],
            })),
          },
          config.corsOrigin
        );
        return;
      }

      if (method === "GET" && pathname === "/mcp/traces") {
        const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
        const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, rawLimit)) : 50;
        sendJson(res, 200, { traces: mcp.getRecentTraces(limit) }, config.corsOrigin);
        return;
      }

      // -------------------------------------------------------------------
      // OAuth 2.1 + PKCE
      // -------------------------------------------------------------------
      if (method === "GET" && pathname === "/auth/pkce/start") {
        const session = oauth.startAuthorization();
        sendJson(res, 200, session, config.corsOrigin);
        return;
      }

      if (method === "POST" && pathname === "/auth/pkce/callback") {
        const body = PkceCallbackSchema.parse(await readJsonBody(req));
        const result = await oauth.exchangeAuthorizationCode(body.state, body.code);
        sendJson(res, 200, result, config.corsOrigin);
        return;
      }

      // -------------------------------------------------------------------
      // Agentic Squad Copilot (Food+IM & Scenes+Dineout)
      // -------------------------------------------------------------------
      if (method === "POST" && pathname === "/copilot/prompt") {
        const raw = await readJsonBody(req);
        assertNoRawVpa(raw);
        const body = CopilotPromptSchema.parse(raw);
        const result = await intentRouter.handlePrompt(body);
        sendJson(res, 200, result, config.corsOrigin);
        return;
      }

      if (method === "GET" && pathname === "/copilot/ledger") {
        if (config.mode === "live") {
          throw new OrchError(
            403,
            "LEDGER_DISABLED_IN_LIVE",
            "Mock copilot ledger endpoint is disabled when SWIGGY_MCP_MODE=live."
          );
        }
        sendJson(
          res,
          200,
          {
            messSkipCredits: waveEngine.listAllMockCredits(),
            dineCashBalances: intentRouter.getDineCashLedger(),
          },
          config.corsOrigin
        );
        return;
      }

      if (method === "POST" && pathname === "/weekend/confirm") {
        const raw = await readJsonBody(req);
        assertNoRawVpa(raw);
        const body = WeekendConfirmSchema.parse(raw);
        const booked = await mcp.dineout.book_table(body);
        const status = await mcp.dineout.get_booking_status({ orderId: booked.orderId });
        sendJson(res, 201, { booking: status }, config.corsOrigin);
        return;
      }

      // -------------------------------------------------------------------
      // Squad UPI Split & NPCI Settlement Middleware
      // -------------------------------------------------------------------
      if (method === "POST" && pathname === "/splits/create") {
        const raw = await readJsonBody(req);
        const result = splitService.createSplit(raw);
        sendJson(res, 201, result, config.corsOrigin);
        return;
      }

      const splitGetMatch = pathname.match(/^\/splits\/([^/]+)$/);
      if (method === "GET" && splitGetMatch?.[1]) {
        const result = splitService.getSplit(safeDecode(splitGetMatch[1]));
        sendJson(res, 200, result, config.corsOrigin);
        return;
      }

      const splitPayMatch = pathname.match(/^\/splits\/([^/]+)\/pay$/);
      if (method === "POST" && splitPayMatch?.[1]) {
        const raw = await readJsonBody(req);
        const result = splitService.recordPayment(safeDecode(splitPayMatch[1]), raw);
        sendJson(res, 200, result, config.corsOrigin);
        return;
      }

      const splitFinalizeMatch = pathname.match(/^\/splits\/([^/]+)\/finalize$/);
      if (method === "POST" && splitFinalizeMatch?.[1]) {
        const raw = await readJsonBody(req);
        const result = await splitService.finalizeSplit(safeDecode(splitFinalizeMatch[1]), raw);
        sendJson(res, result.httpStatus, result, config.corsOrigin);
        return;
      }

      // -------------------------------------------------------------------
      // Instamart Cart Sync Lock Endpoints
      // -------------------------------------------------------------------
      const cartLockMatch = pathname.match(/^\/carts\/im\/([^/]+)\/lock$/);
      if (method === "GET" && cartLockMatch?.[1]) {
        const cartId = safeDecode(cartLockMatch[1]);
        const lock = cartLocks.getLock(cartId);
        sendJson(res, 200, { cartId, locked: Boolean(lock), lock }, config.corsOrigin);
        return;
      }

      const cartUpdateMatch = pathname.match(/^\/carts\/im\/([^/]+)\/update$/);
      if (method === "POST" && cartUpdateMatch?.[1]) {
        const cartId = safeDecode(cartUpdateMatch[1]);
        const raw = await readJsonBody(req);
        const body = ImCartUpdateSchema.parse(raw);
        const headerLockId =
          typeof req.headers["x-cart-lock-id"] === "string"
            ? req.headers["x-cart-lock-id"]
            : body.lockId;
        const headerSource =
          typeof req.headers["x-client-source"] === "string"
            ? req.headers["x-client-source"].toUpperCase()
            : body.source;

        cartLocks.assertCanMutate(cartId, headerLockId, headerSource);
        const updated = await mcp.im.update_cart({
          cartId,
          addressId: body.addressId,
          items: body.items,
        });
        sendJson(res, 200, { cart: updated }, config.corsOrigin);
        return;
      }

      const cartReleaseMatch = pathname.match(/^\/carts\/im\/([^/]+)\/lock\/release$/);
      if (method === "POST" && cartReleaseMatch?.[1]) {
        const cartId = safeDecode(cartReleaseMatch[1]);
        const body = ReleaseLockSchema.parse(await readJsonBody(req));
        const released = cartLocks.release(cartId, body.lockId);
        sendJson(res, 200, { released }, config.corsOrigin);
        return;
      }

      sendJson(
        res,
        404,
        {
          error: {
            code: "ROUTE_NOT_FOUND",
            message: `No route matched ${method} ${pathname}`,
          },
        },
        config.corsOrigin
      );
    } catch (err) {
      if (err instanceof OrchError) {
        sendJson(
          res,
          err.statusCode,
          {
            error: {
              code: err.code,
              message: err.message,
              ...(err.details ? { details: err.details } : {}),
            },
          },
          config.corsOrigin
        );
        return;
      }

      if (err instanceof ZodError) {
        sendJson(
          res,
          400,
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Request validation failed.",
              details: err.flatten(),
            },
          },
          config.corsOrigin
        );
        return;
      }

      console.error("[mcp-orch] Unhandled error:", err);
      sendJson(
        res,
        500,
        {
          error: {
            code: "INTERNAL_ERROR",
            message: "Unexpected server error.",
          },
        },
        config.corsOrigin
      );
    }
  });

  return { server, config, oauth, mcp, waveEngine, cartLocks, intentRouter, splitService };
}
