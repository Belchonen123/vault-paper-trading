import "server-only";

export type AlpacaStatus = "ok" | "down" | "rate_limited" | "invalid_keys" | "missing_keys";

export type AlpacaErrorContext = {
  status: AlpacaStatus;
  message: string;
  statusCode?: number;
  payload?: unknown;
};

export class AlpacaError extends Error {
  status: AlpacaStatus;
  statusCode?: number;
  httpStatus?: number;
  payload?: unknown;

  constructor({ status, message, statusCode, payload }: AlpacaErrorContext) {
    super(message);
    this.name = "AlpacaError";
    this.status = status;
    this.statusCode = statusCode;
    this.httpStatus = statusCode;
    this.payload = payload;
  }
}

/** Returns a user-safe message for a classified Alpaca status. */
export function getSafeAlpacaMessage(status: AlpacaStatus) {
  if (status === "invalid_keys") {
    return "Alpaca connection failed. Check your API keys.";
  }

  if (status === "rate_limited") {
    return "Slowing down to respect API limits.";
  }

  if (status === "missing_keys") {
    return "Alpaca keys are not configured.";
  }

  if (status === "down") {
    return "Alpaca is temporarily unavailable. Cached data is shown.";
  }

  return null;
}
