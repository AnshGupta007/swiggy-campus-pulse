import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, loadDotEnv, type AnalyticsConfig } from "./config.js";
import { AnalyticsError, isAnalyticsError } from "./errors.js";
import {
  computeSensitivityReport,
  computeUnitEconomicsReport,
  parseSensitivityQuery,
} from "./services/cfo-engine.js";
import { getCrtPilotReport, parseCrtQuery } from "./services/crt-engine.js";
import { seedExamNightScenario } from "./services/exam-night-seeder.js";
import type { UpstreamContext } from "./types.js";
import { renderAnalyticsDashboardHtml } from "./ui/analytics-html.js";
import { resolveUpstreamContext } from "./upstream.js";

const SERVICE_NAME = "@campus-pulse/analytics";
const SERVICE_VERSION = "0.1.0";
const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB

export interface AnalyticsServerOptions {
  fetchFn?: typeof fetch;
  startedAtMs?: number;
}

const ROUTE_ALLOWED_METHODS: Record<string, string[]> = {
  "/": ["GET", "HEAD", "OPTIONS"],
  "/health": ["GET", "HEAD", "OPTIONS"],
  "/analytics": ["GET", "HEAD", "OPTIONS"],
  "/metrics/unit-economics": ["GET", "HEAD", "OPTIONS"],
  "/metrics/sensitivity": ["GET", "HEAD", "OPTIONS"],
  "/pilot/crt": ["GET", "HEAD", "OPTIONS"],
  "/demo/seed-exam-night": ["POST", "OPTIONS"],
};

function normalizePath(pathname: string): string {
  if (pathname === "/") {
    return "/";
  }
  const stripped = pathname.replace(/\/+$/, "");
  return stripped || "/";
}

function applyCorsHeaders(res: ServerResponse, config: AnalyticsConfig): void {
  res.setHeader("Access-Control-Allow-Origin", config.corsOrigin);
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
  res.setHeader("X-Content-Type-Options", "nosniff");
}

function sendJson(
  res: ServerResponse,
  config: AnalyticsConfig,
  statusCode: number,
  payload: unknown,
  options?: { headOnly?: boolean; extraHeaders?: Record<string, string> }
): void {
  applyCorsHeaders(res, config);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (options?.extraHeaders) {
    for (const [key, value] of Object.entries(options.extraHeaders)) {
      res.setHeader(key, value);
    }
  }
  const body = JSON.stringify(payload);
  res.setHeader("Content-Length", Buffer.byteLength(body, "utf8"));
  res.statusCode = statusCode;
  if (options?.headOnly) {
    res.end();
    return;
  }
  res.end(body);
}

function sendHtml(
  res: ServerResponse,
  config: AnalyticsConfig,
  statusCode: number,
  html: string,
  headOnly = false
): void {
  applyCorsHeaders(res, config);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Content-Length", Buffer.byteLength(html, "utf8"));
  res.statusCode = statusCode;
  if (headOnly) {
    res.end();
    return;
  }
  res.end(html);
}

function sendError(
  res: ServerResponse,
  config: AnalyticsConfig,
  err: unknown,
  headOnly = false
): void {
  if (isAnalyticsError(err)) {
    const extraHeaders: Record<string, string> = {};
    if (
      err.code === "METHOD_NOT_ALLOWED" &&
      err.details &&
      typeof err.details === "object" &&
      "allowedMethods" in err.details &&
      Array.isArray((err.details as { allowedMethods: unknown }).allowedMethods)
    ) {
      extraHeaders.Allow = (err.details as { allowedMethods: string[] }).allowedMethods.join(", ");
    }
    sendJson(
      res,
      config,
      err.statusCode,
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      },
      { headOnly, extraHeaders }
    );
    return;
  }

  console.error("[analytics] Unhandled error:", err);
  sendJson(
    res,
    config,
    500,
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected internal server error occurred.",
      },
    },
    { headOnly }
  );
}

async function readOptionalJsonBody(
  req: IncomingMessage
): Promise<Record<string, unknown> | undefined> {
  const rawContentLength = req.headers["content-length"];
  if (rawContentLength !== undefined) {
    const contentLength = Number.parseInt(
      Array.isArray(rawContentLength) ? rawContentLength[0] ?? "" : rawContentLength,
      10
    );
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      req.resume();
      throw AnalyticsError.payloadTooLarge(MAX_BODY_BYTES);
    }
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.byteLength;
    if (totalBytes > MAX_BODY_BYTES) {
      throw AnalyticsError.payloadTooLarge(MAX_BODY_BYTES);
    }
    chunks.push(buf);
  }

  if (totalBytes === 0) {
    return undefined;
  }

  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) {
    return undefined;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw AnalyticsError.validation("Request body must be valid JSON when provided.");
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw AnalyticsError.validation("Request body must be a JSON object when provided.");
  }

  return parsed as Record<string, unknown>;
}

function attachUpstreamContext<T extends object>(
  payload: T,
  ctx: UpstreamContext
): T & UpstreamContext {
  return {
    dataSource: ctx.dataSource,
    upstream: ctx.upstream,
    ...payload,
  };
}

/**
 * Creates the standalone Phase 5 HTTP server without starting it.
 */
export function createAnalyticsServer(
  config: AnalyticsConfig,
  options: AnalyticsServerOptions = {}
): Server {
  const fetchFn = options.fetchFn ?? fetch;
  const startedAtMs = options.startedAtMs ?? Date.now();
  const dashboardHtml = renderAnalyticsDashboardHtml();

  return createServer((req, res) => {
    const method = (req.method ?? "GET").toUpperCase();
    const headOnly = method === "HEAD";

    void (async () => {
      const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
      const pathname = normalizePath(url.pathname);

      const allowedMethods = ROUTE_ALLOWED_METHODS[pathname];
      if (!allowedMethods) {
        throw AnalyticsError.routeNotFound(method, url.pathname);
      }

      if (method === "OPTIONS") {
        applyCorsHeaders(res, config);
        res.setHeader("Allow", allowedMethods.join(", "));
        res.statusCode = 204;
        res.end();
        return;
      }

      if (!allowedMethods.includes(method)) {
        throw AnalyticsError.methodNotAllowed(method, url.pathname, allowedMethods);
      }

      if (pathname === "/") {
        applyCorsHeaders(res, config);
        res.setHeader("Location", "/analytics");
        res.setHeader("Cache-Control", "no-store");
        res.statusCode = 302;
        res.end();
        return;
      }

      if (pathname === "/analytics") {
        sendHtml(res, config, 200, dashboardHtml, headOnly);
        return;
      }

      if (pathname === "/health") {
        const ctx = await resolveUpstreamContext(config, fetchFn);
        const uptimeSeconds = Math.max(0, Math.round(((Date.now() - startedAtMs) / 1000) * 100) / 100);
        sendJson(
          res,
          config,
          200,
          {
            status: "ok",
            service: SERVICE_NAME,
            version: SERVICE_VERSION,
            mode: config.mode,
            store: "memory",
            dataSource: ctx.dataSource,
            upstream: ctx.upstream,
            uptimeSeconds,
            timestamp: new Date().toISOString(),
          },
          { headOnly }
        );
        return;
      }

      if (pathname === "/metrics/unit-economics") {
        const ctx = await resolveUpstreamContext(config, fetchFn);
        const report = computeUnitEconomicsReport();
        sendJson(res, config, 200, attachUpstreamContext(report, ctx), { headOnly });
        return;
      }

      if (pathname === "/metrics/sensitivity") {
        const overrides = parseSensitivityQuery(url.searchParams);
        const ctx = await resolveUpstreamContext(config, fetchFn);
        const report = computeSensitivityReport(overrides);
        sendJson(res, config, 200, attachUpstreamContext(report, ctx), { headOnly });
        return;
      }

      if (pathname === "/pilot/crt") {
        const crtOptions = parseCrtQuery(url.searchParams);
        const ctx = await resolveUpstreamContext(config, fetchFn);
        const report = getCrtPilotReport(crtOptions);
        sendJson(res, config, 200, attachUpstreamContext(report, ctx), { headOnly });
        return;
      }

      if (pathname === "/demo/seed-exam-night") {
        await readOptionalJsonBody(req);
        const ctx = await resolveUpstreamContext(config, fetchFn);
        const payload = seedExamNightScenario();
        sendJson(res, config, 200, attachUpstreamContext(payload, ctx), { headOnly });
        return;
      }
    })().catch((err) => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      sendError(res, config, err, headOnly);
    });
  });
}

export async function startAnalyticsServer(
  config: AnalyticsConfig = loadConfig()
): Promise<Server> {
  const server = createAnalyticsServer(config);
  await new Promise<void>((resolveListen, rejectListen) => {
    const onError = (err: Error) => {
      server.off("listening", onListening);
      rejectListen(err);
    };
    const onListening = () => {
      server.off("error", onError);
      resolveListen();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(config.port, config.host);
  });
  return server;
}

const isDirectEntry =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry) {
  loadDotEnv();
  const config = loadConfig();
  startAnalyticsServer(config)
    .then((server) => {
      const address = server.address();
      const bindLabel =
        typeof address === "string"
          ? address
          : `http://${config.host === "0.0.0.0" ? "localhost" : config.host}:${config.port}`;
      console.log(
        `[${SERVICE_NAME}] Listening on ${bindLabel} (dashboard: ${bindLabel}/analytics, mode: ${config.mode})`
      );

      const shutdown = (signal: string) => {
        console.log(`[${SERVICE_NAME}] Received ${signal}, shutting down gracefully...`);
        server.close((closeErr) => {
          if (closeErr) {
            console.error(`[${SERVICE_NAME}] Error closing server:`, closeErr);
            process.exit(1);
          }
          process.exit(0);
        });
      };

      process.once("SIGINT", () => shutdown("SIGINT"));
      process.once("SIGTERM", () => shutdown("SIGTERM"));
    })
    .catch((err) => {
      console.error(`[${SERVICE_NAME}] Failed to start:`, err);
      process.exit(1);
    });
}
