export class OrchError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "OrchError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const RAW_VPA_FORBIDDEN_KEYS = new Set([
  "vpa",
  "vpaaddress",
  "vpaid",
  "upiid",
  "upivpa",
  "upihandle",
  "collectvpa",
  "upicollect",
  "payervpa",
  "payeeaddress",
]);

/**
 * Recursively scan any inbound request payload for raw VPA / UPI Collect fields.
 * Per Swiggy MCP & NPCI guidelines, agents must never collect or prompt for raw VPAs.
 */
export function assertNoRawVpa(payload: unknown, path = "body"): void {
  if (payload === null || typeof payload !== "object") return;
  if (Array.isArray(payload)) {
    payload.forEach((item, idx) => assertNoRawVpa(item, `${path}[${idx}]`));
    return;
  }
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    const normalized = key.toLowerCase().replace(/[_-]/g, "");
    if (RAW_VPA_FORBIDDEN_KEYS.has(normalized)) {
      throw new OrchError(
        400,
        "RAW_VPA_NOT_ALLOWED",
        `Raw VPA / UPI Collect field '${path}.${key}' is prohibited. Use UPI Intent or Scan-QR flows only.`,
        { field: `${path}.${key}`, allowedMethods: ["UPI_INTENT", "UPI_QR"] }
      );
    }
    if (normalized === "method" && typeof value === "string" && value.toUpperCase() === "UPI_COLLECT") {
      throw new OrchError(
        400,
        "RAW_VPA_NOT_ALLOWED",
        "UPI_COLLECT is disabled. Use UPI_INTENT or UPI_QR settlement only.",
        { field: `${path}.${key}`, allowedMethods: ["UPI_INTENT", "UPI_QR"] }
      );
    }
    if (typeof value === "object" && value !== null) {
      assertNoRawVpa(value, `${path}.${key}`);
    }
  }
}
