import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import type { ZodType, ZodTypeDef } from "zod";
import {
  CAMPUS_PULSE_OPENAPI,
  DispatchWaveRequestSchema,
  EvaluateWaveRequestSchema,
  JoinWaveRequestSchema,
  MESS_SKIP_RULES,
  MessSkipRequestSchema,
  PRICING_RULES,
  RackAssignRequestSchema,
  RackUnlockRequestSchema,
  RedeemMessCreditRequestSchema,
  WAVE_RULES,
  toIstIsoString,
} from "@campus-pulse/contracts";
import type { WaveEngineConfig } from "./config.js";
import { AppError, isAppError } from "./errors.js";
import { SwiggyMcpBridge } from "./services/mcp-adapter.js";
import { MessSkipService } from "./services/mess-skip-service.js";
import { RackService } from "./services/rack-service.js";
import { WaveService } from "./services/wave-service.js";
import type { WaveEngineRepository } from "./store/repository.js";

export interface WaveEngineRuntime {
  app: express.Express;
  waveService: WaveService;
  rackService: RackService;
  messSkipService: MessSkipService;
  mcpBridge: SwiggyMcpBridge;
}

function parseBody<T>(schema: ZodType<T, ZodTypeDef, unknown>, body: unknown): T {
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid request body", parsed.error.flatten());
  }
  return parsed.data;
}

function paramValue(req: Request, name: string): string {
  const raw = req.params[name];
  if (typeof raw === "string" && raw.length > 0) return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string" && raw[0].length > 0) return raw[0];
  throw new AppError(400, "MISSING_PARAM", `Missing required path parameter '${name}'`);
}

export function createWaveEngineApp(
  repo: WaveEngineRepository,
  config: WaveEngineConfig
): WaveEngineRuntime {
  const startedAt = Date.now();
  const mcpBridge = new SwiggyMcpBridge(config.mode, config.mcpBaseUrl);
  const rackService = new RackService(repo, config.sealSecret, mcpBridge);
  const waveService = new WaveService(repo, rackService, mcpBridge);
  const messSkipService = new MessSkipService(repo);

  const app = express();
  app.disable("x-powered-by");
  app.use(
    cors({
      origin: config.corsOrigins.includes("*") ? true : config.corsOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "256kb" }));

  // -------------------------------------------------------------------------
  // Health, contract, sites & catalog
  // -------------------------------------------------------------------------

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "wave-engine",
      version: "0.1.0",
      mode: config.mode,
      store: repo.kind,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      timestamp: toIstIsoString(new Date()),
    });
  });

  app.get("/openapi.json", (_req, res) => {
    res.json(CAMPUS_PULSE_OPENAPI);
  });

  app.get("/sites", (_req, res) => {
    res.json({ sites: repo.listSites() });
  });

  app.get("/catalog", (_req, res) => {
    res.json({
      pricingRules: PRICING_RULES,
      waveRules: WAVE_RULES,
      messSkipRules: MESS_SKIP_RULES,
      restaurants: repo.listRestaurants(),
      instamartNightDropSkus: repo.listInstamartSkus(),
    });
  });

  // -------------------------------------------------------------------------
  // Wave countdown & batching engine
  // -------------------------------------------------------------------------

  app.post("/waves/join", async (req, res) => {
    const input = parseBody(JoinWaveRequestSchema, req.body);
    const result = await waveService.joinWave(input);
    res.status(201).json(result);
  });

  app.get("/waves/:siteId/active", (req, res) => {
    const siteId = paramValue(req, "siteId");
    const nowIso = typeof req.query.now === "string" ? req.query.now : undefined;
    const includeFallback = req.query.includeFallback === "true";
    res.json(waveService.getActiveWaves(siteId, { nowIso, includeFallback }));
  });

  app.get("/waves/:waveId", (req, res) => {
    res.json(waveService.getWaveDetail(paramValue(req, "waveId")));
  });

  app.post("/waves/:waveId/evaluate", async (req, res) => {
    const waveId = paramValue(req, "waveId");
    const input = parseBody(EvaluateWaveRequestSchema, req.body);
    res.json(await waveService.evaluateWave(waveId, input));
  });

  app.post("/waves/:waveId/dispatch", async (req, res) => {
    const waveId = paramValue(req, "waveId");
    const input = parseBody(DispatchWaveRequestSchema, req.body);
    res.json(await waveService.dispatchWave(waveId, input));
  });

  // -------------------------------------------------------------------------
  // Passive QR thermal drop-rack cubby allocator
  // -------------------------------------------------------------------------

  app.get("/racks/:rackId", (req, res) => {
    res.json(rackService.getRackOverview(paramValue(req, "rackId")));
  });

  app.post("/racks/:rackId/assign", async (req, res) => {
    const rackId = paramValue(req, "rackId");
    const input = parseBody(RackAssignRequestSchema, req.body);
    const result = await rackService.assignRackCubbies(rackId, input);
    res.status(201).json(result);
  });

  app.post("/racks/:rackId/unlock", async (req, res) => {
    const rackId = paramValue(req, "rackId");
    const input = parseBody(RackUnlockRequestSchema, req.body);
    res.json(await rackService.unlockCubby(rackId, input));
  });

  // -------------------------------------------------------------------------
  // Optional Mess-Skip Credit Booster ledger
  // -------------------------------------------------------------------------

  app.post("/mess/skip", (req, res) => {
    const input = parseBody(MessSkipRequestSchema, req.body);
    const result = messSkipService.skipMeal(input);
    res.status(201).json(result);
  });

  app.get("/mess/credits/:studentId", (req, res) => {
    const studentId = paramValue(req, "studentId");
    const monthKey = typeof req.query.month === "string" ? req.query.month : undefined;
    // Always evaluate credit expiry against server time, ignoring untrusted client `now` query params.
    res.json(messSkipService.getStudentCredits(studentId, { monthKey }));
  });

  app.post("/mess/credits/:creditId/redeem", (req, res) => {
    const creditId = paramValue(req, "creditId");
    const input = parseBody(RedeemMessCreditRequestSchema, req.body);
    // Strip client-supplied redeemedAt at the HTTP trust boundary.
    const { redeemedAt: _ignored, ...safeInput } = input;
    res.json(messSkipService.redeemCredit(creditId, safeInput));
  });

  // -------------------------------------------------------------------------
  // 404 & centralized error handler
  // -------------------------------------------------------------------------

  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: "ROUTE_NOT_FOUND",
        message: `No route matches ${req.method} ${req.path}`,
      },
    });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (isAppError(err)) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      });
      return;
    }

    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({
        error: {
          code: "INVALID_JSON",
          message: "Malformed JSON request body",
        },
      });
      return;
    }

    console.error("[wave-engine] Unhandled error:", err);
    res.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error",
      },
    });
  });

  return { app, waveService, rackService, messSkipService, mcpBridge };
}
