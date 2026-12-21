export type AnalyticsErrorCode =
  | "VALIDATION_ERROR"
  | "ROUTE_NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "INTERNAL_ERROR";

export class AnalyticsError extends Error {
  public readonly statusCode: number;
  public readonly code: AnalyticsErrorCode | string;
  public readonly details?: unknown;

  constructor(
    statusCode: number,
    code: AnalyticsErrorCode | string,
    message: string,
    details?: unknown
  ) {
    super(message);
    this.name = "AnalyticsError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static validation(message: string, details?: unknown): AnalyticsError {
    return new AnalyticsError(400, "VALIDATION_ERROR", message, details);
  }

  static routeNotFound(method: string, path: string): AnalyticsError {
    return new AnalyticsError(404, "ROUTE_NOT_FOUND", `Route not found: ${method} ${path}`);
  }

  static methodNotAllowed(
    method: string,
    path: string,
    allowedMethods: string[]
  ): AnalyticsError {
    return new AnalyticsError(
      405,
      "METHOD_NOT_ALLOWED",
      `Method ${method} is not allowed for ${path}. Allowed: ${allowedMethods.join(", ")}`,
      { allowedMethods }
    );
  }

  static payloadTooLarge(maxBytes = 1024 * 1024): AnalyticsError {
    return new AnalyticsError(
      413,
      "PAYLOAD_TOO_LARGE",
      `Request body exceeds ${maxBytes} bytes limit.`
    );
  }
}

export function isAnalyticsError(err: unknown): err is AnalyticsError {
  return err instanceof AnalyticsError;
}
