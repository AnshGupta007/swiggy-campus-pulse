import { createHash, randomBytes } from "node:crypto";
import type { McpOrchConfig } from "../config.js";
import { OrchError } from "../errors.js";

export interface PkceSession {
  state: string;
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  authorizationUrl: string;
  createdAt: number;
  expiresAt: number;
}

export interface OAuthTokenState {
  accessToken: string;
  refreshToken?: string;
  tokenType: "Bearer";
  expiresAt?: number;
  scope: string;
}

function base64Url(buf: Buffer): string {
  return buf.toString("base64url");
}

export function generateCodeVerifier(byteLength = 32): string {
  return base64Url(randomBytes(byteLength));
}

export function deriveCodeChallengeS256(codeVerifier: string): string {
  return createHash("sha256").update(codeVerifier, "ascii").digest("base64url");
}

/**
 * OAuth 2.1 + PKCE (RFC 7636 S256) configuration and token manager for live Swiggy MCP servers.
 * Never logs or serializes raw access tokens or code verifiers in public metadata endpoints.
 */
export class OAuthPkceManager {
  private readonly cfg: McpOrchConfig["oauth"];
  private readonly pendingSessions = new Map<string, PkceSession>();
  private tokenState: OAuthTokenState | null;
  private readonly pkceTtlMs = 10 * 60 * 1000;

  constructor(cfg: McpOrchConfig["oauth"]) {
    this.cfg = cfg;
    this.tokenState = cfg.accessToken
      ? {
          accessToken: cfg.accessToken,
          refreshToken: cfg.refreshToken,
          tokenType: "Bearer",
          scope: cfg.scope,
        }
      : null;
  }

  startAuthorization(): Omit<PkceSession, "codeVerifier"> {
    this.pruneExpired();
    const state = base64Url(randomBytes(24));
    const codeVerifier = generateCodeVerifier(32);
    const codeChallenge = deriveCodeChallengeS256(codeVerifier);
    const url = new URL(this.cfg.authorizeUrl);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", this.cfg.clientId);
    url.searchParams.set("redirect_uri", this.cfg.redirectUri);
    url.searchParams.set("scope", this.cfg.scope);
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");

    const now = Date.now();
    const session: PkceSession = {
      state,
      codeVerifier,
      codeChallenge,
      codeChallengeMethod: "S256",
      authorizationUrl: url.toString(),
      createdAt: now,
      expiresAt: now + this.pkceTtlMs,
    };
    this.pendingSessions.set(state, session);

    return {
      state: session.state,
      codeChallenge: session.codeChallenge,
      codeChallengeMethod: session.codeChallengeMethod,
      authorizationUrl: session.authorizationUrl,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
    };
  }

  async exchangeAuthorizationCode(state: string, code: string): Promise<{
    authenticated: boolean;
    tokenType: "Bearer";
    scope: string;
    expiresAt?: number;
  }> {
    this.pruneExpired();
    const session = this.pendingSessions.get(state);
    if (!session) {
      throw new OrchError(400, "PKCE_STATE_INVALID", "Unknown or expired OAuth PKCE state.");
    }

    const body = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: this.cfg.clientId,
      redirect_uri: this.cfg.redirectUri,
      code,
      code_verifier: session.codeVerifier,
    });

    const res = await fetch(this.cfg.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new OrchError(
        502,
        "OAUTH_TOKEN_EXCHANGE_FAILED",
        `OAuth 2.1 PKCE token exchange failed with HTTP ${res.status}.`
      );
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };
    if (!data.access_token) {
      throw new OrchError(502, "OAUTH_TOKEN_MISSING", "Token endpoint omitted access_token.");
    }

    // Consume PKCE state only after successful token exchange.
    this.pendingSessions.delete(state);

    this.tokenState = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      tokenType: "Bearer",
      expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : undefined,
      scope: data.scope ?? this.cfg.scope,
    };

    return {
      authenticated: true,
      tokenType: "Bearer",
      scope: this.tokenState.scope,
      expiresAt: this.tokenState.expiresAt,
    };
  }

  async refreshAccessToken(): Promise<string> {
    if (!this.tokenState?.refreshToken) {
      throw new OrchError(
        401,
        "OAUTH_REFRESH_UNAVAILABLE",
        "Access token expired and no OAuth refresh token is configured."
      );
    }

    const body = new URLSearchParams({
      grant_type: "refresh_token",
      client_id: this.cfg.clientId,
      refresh_token: this.tokenState.refreshToken,
    });

    const res = await fetch(this.cfg.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new OrchError(
        401,
        "OAUTH_REFRESH_FAILED",
        `OAuth 2.1 token refresh failed with HTTP ${res.status}.`
      );
    }
    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };
    if (!data.access_token) {
      throw new OrchError(401, "OAUTH_TOKEN_MISSING", "Refresh token endpoint omitted access_token.");
    }
    this.tokenState = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? this.tokenState.refreshToken,
      tokenType: "Bearer",
      expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : undefined,
      scope: data.scope ?? this.tokenState.scope,
    };
    return this.tokenState.accessToken;
  }

  async getBearerToken(): Promise<string> {
    if (!this.tokenState) {
      throw new OrchError(
        401,
        "SWIGGY_OAUTH_REQUIRED",
        "SWIGGY_MCP_MODE=live requires an OAuth 2.1 PKCE Bearer token. Set SWIGGY_OAUTH_ACCESS_TOKEN or complete GET /auth/pkce/start."
      );
    }
    if (this.tokenState.expiresAt && this.tokenState.expiresAt <= Date.now() + 15_000) {
      return this.refreshAccessToken();
    }
    return this.tokenState.accessToken;
  }

  getPublicStatus(): {
    flow: "oauth2.1-pkce-s256";
    clientId: string;
    authorizeUrl: string;
    tokenUrl: string;
    redirectUri: string;
    scope: string;
    hasAccessToken: boolean;
    hasRefreshToken: boolean;
  } {
    return {
      flow: "oauth2.1-pkce-s256",
      clientId: this.cfg.clientId,
      authorizeUrl: this.cfg.authorizeUrl,
      tokenUrl: this.cfg.tokenUrl,
      redirectUri: this.cfg.redirectUri,
      scope: this.cfg.scope,
      hasAccessToken: Boolean(this.tokenState?.accessToken),
      hasRefreshToken: Boolean(this.tokenState?.refreshToken),
    };
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [state, sess] of this.pendingSessions) {
      if (sess.expiresAt <= now) {
        this.pendingSessions.delete(state);
      }
    }
  }
}
