import { OrchError } from "../errors.js";
import type { McpServerName } from "./catalog.js";
import type { OAuthPkceManager } from "./oauth-pkce.js";

interface JsonRpcResponse<T = unknown> {
  jsonrpc: "2.0";
  id?: string | number | null;
  result?: T;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

interface McpToolCallContent {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: unknown;
  isError?: boolean;
}

/**
 * Parse a Streamable HTTP response supporting both `application/json`
 * and Server-Sent Events (`text/event-stream`).
 */
export function parseStreamableHttpPayload<T>(
  contentType: string,
  rawBody: string,
  expectedId?: number | string
): JsonRpcResponse<T> {
  const lower = contentType.toLowerCase();
  if (lower.includes("text/event-stream")) {
    const blocks = rawBody.split(/\r?\n\r?\n/);
    let matched: JsonRpcResponse<T> | null = null;
    let lastJson: JsonRpcResponse<T> | null = null;
    for (const block of blocks) {
      const dataLines = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim());
      if (dataLines.length === 0) continue;
      const joined = dataLines.join("\n").trim();
      if (!joined || joined === "[DONE]") continue;
      try {
        const candidate = JSON.parse(joined) as JsonRpcResponse<T>;
        lastJson = candidate;
        if (expectedId !== undefined && candidate.id === expectedId) {
          matched = candidate;
        }
      } catch {
        // Ignore non-JSON SSE keepalive comments/events.
      }
    }
    const chosen = matched ?? lastJson;
    if (!chosen) {
      throw new OrchError(502, "MCP_SSE_EMPTY", "Streamable HTTP SSE stream contained no JSON-RPC payload.");
    }
    return chosen;
  }

  try {
    return JSON.parse(rawBody) as JsonRpcResponse<T>;
  } catch {
    throw new OrchError(502, "MCP_INVALID_JSON", "Streamable HTTP response contained invalid JSON.");
  }
}

/**
 * Streamable HTTP JSON-RPC 2.0 client for a single remote Swiggy MCP server.
 */
export class StreamableHttpMcpClient {
  readonly server: McpServerName;
  readonly endpointUrl: string;
  private readonly oauth: OAuthPkceManager;
  private readonly timeoutMs: number;
  private sessionId: string | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private rpcCounter = 0;

  constructor(
    server: McpServerName,
    endpointUrl: string,
    oauth: OAuthPkceManager,
    timeoutMs = 8000
  ) {
    this.server = server;
    this.endpointUrl = endpointUrl;
    this.oauth = oauth;
    this.timeoutMs = timeoutMs;
  }

  private nextId(): number {
    this.rpcCounter += 1;
    return this.rpcCounter;
  }

  private async postRpc<T>(
    method: string,
    params: Record<string, unknown>,
    isNotification = false,
    retriedAuth = false
  ): Promise<T> {
    const bearer = await this.oauth.getBearerToken();
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${bearer}`,
    };
    if (this.sessionId) {
      headers["mcp-session-id"] = this.sessionId;
    }

    const requestId = isNotification ? undefined : this.nextId();
    const payload: Record<string, unknown> = {
      jsonrpc: "2.0",
      method,
      params,
    };
    if (requestId !== undefined) {
      payload.id = requestId;
    }

    let res: Response;
    try {
      res = await fetch(this.endpointUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw new OrchError(
        502,
        "MCP_NETWORK_ERROR",
        `Swiggy MCP [${this.server}] request failed for '${method}'.`,
        { server: this.server, method, reason: err instanceof Error ? err.message : "network error" }
      );
    }

    const returnedSession = res.headers.get("mcp-session-id");
    if (returnedSession) {
      this.sessionId = returnedSession;
    }

    if (res.status === 202 && isNotification) {
      return undefined as T;
    }

    if (res.status === 401 && !retriedAuth) {
      await this.oauth.refreshAccessToken();
      return this.postRpc<T>(method, params, isNotification, true);
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new OrchError(
        res.status === 401 ? 401 : 502,
        "MCP_HTTP_ERROR",
        `Swiggy MCP [${this.server}] returned HTTP ${res.status} for '${method}'.`,
        { server: this.server, method, upstreamSnippet: errText.slice(0, 240) }
      );
    }

    if (isNotification) {
      return undefined as T;
    }

    const rawBody = await res.text();
    const parsed = parseStreamableHttpPayload<T>(
      res.headers.get("content-type") ?? "",
      rawBody,
      requestId
    );
    if (parsed.error) {
      throw new OrchError(502, "MCP_RPC_ERROR", parsed.error.message, {
        server: this.server,
        method,
        rpcCode: parsed.error.code,
      });
    }
    return parsed.result as T;
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    if (!this.initPromise) {
      this.initPromise = (async () => {
        await this.postRpc("initialize", {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: {
            name: "swiggy-campus-pulse-mcp-orch",
            version: "0.1.0",
          },
        });
        await this.postRpc("notifications/initialized", {}, true);
        this.initialized = true;
      })().finally(() => {
        this.initPromise = null;
      });
    }
    await this.initPromise;
  }

  async callTool<T>(toolName: string, args: Record<string, unknown>): Promise<T> {
    await this.ensureInitialized();
    const result = await this.postRpc<McpToolCallContent>("tools/call", {
      name: toolName,
      arguments: args,
    });

    if (result?.isError) {
      const text = result.content?.find((c) => c.type === "text")?.text ?? "MCP tool reported an error.";
      throw new OrchError(502, "MCP_TOOL_ERROR", text, {
        server: this.server,
        tool: toolName,
      });
    }

    if (result?.structuredContent !== undefined) {
      return result.structuredContent as T;
    }

    const textBlock = result?.content?.find((c) => c.type === "text")?.text;
    if (textBlock) {
      try {
        return JSON.parse(textBlock) as T;
      } catch {
        return { text: textBlock } as unknown as T;
      }
    }

    return result as unknown as T;
  }
}
