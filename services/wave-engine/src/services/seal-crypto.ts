import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export interface SealPayload {
  rackId: string;
  cubbyId: string;
  orderId: string;
  waveId: string | null;
  nonce: string;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Generates a tamper-evident HMAC-SHA256 signed QR bag seal token.
 * Format: `CPSEAL.<base64url(payload)>.<base64url(hmac)>`
 */
export function generateSealToken(
  input: Omit<SealPayload, "nonce">,
  secret: string
): string {
  const payload: SealPayload = {
    ...input,
    nonce: randomBytes(6).toString("hex"),
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = signPayload(encoded, secret);
  return `CPSEAL.${encoded}.${sig}`;
}

export function verifySealToken(
  token: string,
  expectedToken: string,
  secret: string
): { valid: boolean; payload?: SealPayload; reason?: string } {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "CPSEAL" || !parts[1] || !parts[2]) {
    return { valid: false, reason: "MALFORMED_SEAL_TOKEN" };
  }
  const expectedSig = signPayload(parts[1], secret);
  if (!safeEqual(parts[2], expectedSig)) {
    return { valid: false, reason: "INVALID_SEAL_SIGNATURE" };
  }
  if (!safeEqual(token, expectedToken)) {
    return { valid: false, reason: "SEAL_TOKEN_MISMATCH" };
  }
  try {
    const parsed = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as SealPayload;
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: "INVALID_SEAL_PAYLOAD" };
  }
}

export function generateUnlockOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function verifyUnlockOtp(providedOtp: string, storedOtp: string): boolean {
  return safeEqual(providedOtp, storedOtp);
}

export function buildQrUnlockPayload(rackId: string, cubbyId: string, token: string): string {
  const params = new URLSearchParams({ rackId, cubbyId, seal: token });
  return `campus-pulse://unlock?${params.toString()}`;
}
