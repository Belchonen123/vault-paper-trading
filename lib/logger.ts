import { captureException } from "@/lib/observability/error-tracker";

const sensitivePatterns = [
  /APCA-API-KEY-ID["']?\s*[:=]\s*["']?[^"',\s]+/gi,
  /APCA-API-SECRET-KEY["']?\s*[:=]\s*["']?[^"',\s]+/gi,
  /api[_-]?key["']?\s*[:=]\s*["']?[^"',\s]+/gi,
  /secret["']?\s*[:=]\s*["']?[^"',\s]+/gi,
  /authorization["']?\s*[:=]\s*["']?[^"',]+/gi,
  /bearer\s+[a-z0-9._-]+/gi,
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
];

type LogLevel = "debug" | "info" | "warn" | "error";

const levelValues: Record<LogLevel, number> = { debug: 20, info: 30, warn: 40, error: 50 };
const redactedKeys = new Set(["apiKey", "api_key", "secret", "token", "authorization", "password"]);

function redact(value: unknown, depth = 0): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value) || depth > 1) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      key,
      redactedKeys.has(key) ? "[REDACTED]" : redact(item, depth + 1),
    ]),
  );
}

/**
 * Small structured logger with the same call shape as the `pino` logger it
 * replaces. `pino` relies on Node streams and worker threads, which are not
 * available on ChatGPT Sites (Cloudflare Workers); one JSON line per event on
 * the console is what the platform's log viewer collects.
 */
function write(level: LogLevel, fields: unknown, message: string) {
  const minimum = process.env.NODE_ENV === "development" ? levelValues.debug : levelValues.info;
  if (levelValues[level] < minimum) {
    return;
  }

  const line = JSON.stringify({
    level,
    time: new Date().toISOString(),
    service: "vault",
    environment: process.env.NODE_ENV,
    ...(redact(fields) as Record<string, unknown>),
    msg: message,
  });

  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

const logger = {
  debug: (fields: unknown, message: string) => write("debug", fields, message),
  info: (fields: unknown, message: string) => write("info", fields, message),
  warn: (fields: unknown, message: string) => write("warn", fields, message),
  error: (fields: unknown, message: string) => write("error", fields, message),
};

export type LogContext = {
  userId?: string;
  user_id?: string;
  route?: string;
  action?: string;
  status?: number;
  status_code?: number;
  duration_ms?: number;
  error_id?: string;
  trace_id?: string;
  [key: string]: unknown;
};

export function scrubSensitive(value: unknown): unknown {
  if (typeof value === "string") {
    return sensitivePatterns.reduce(
      (current, pattern) => current.replace(pattern, "[REDACTED]"),
      value,
    );
  }

  if (Array.isArray(value)) {
    return value.map(scrubSensitive);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        /key|secret|token|authorization|password|body/i.test(key)
          ? "[REDACTED]"
          : scrubSensitive(item),
      ]),
    );
  }

  return value;
}

export function logInfo(message: string, context: LogContext = {}) {
  logger.info(normalizeContext(context), message);
}

export function logWarn(message: string, context: LogContext = {}) {
  logger.warn(normalizeContext(context), message);
}

export function logDebug(message: string, context: LogContext = {}) {
  if (process.env.NODE_ENV === "development") {
    logger.debug(normalizeContext(context), message);
  }
}

export function logServerError(error: unknown, context: LogContext) {
  const errorId = captureException(error, {
    tags: {
      route: context.route,
      user_id: context.userId ?? context.user_id,
      action: context.action,
    },
    extra: scrubSensitive(context) as Record<string, unknown>,
  });
  const normalizedError =
    error instanceof Error
      ? { name: error.name, message: error.message, stack: error.stack }
      : error;

  const normalizedContext = normalizeContext(context);
  logger.error(scrubSensitive({
    ...normalizedContext,
    error_id: errorId,
    error: normalizedError,
  }), "server_error");
}

export async function withRequestLogging<T>(
  route: string,
  action: string,
  handler: () => Promise<T>,
  context: Omit<LogContext, "route" | "action"> = {},
) {
  const start = Date.now();
  logInfo("request_start", { ...context, route, action });
  try {
    const result = await handler();
    logInfo("request_complete", {
      ...context,
      route,
      action,
      duration_ms: Date.now() - start,
      status_code: typeof context.status_code === "number"
        ? context.status_code
        : typeof context.status === "number"
          ? context.status
          : undefined,
    });
    return result;
  } catch (error) {
    logServerError(error, {
      ...context,
      route,
      action,
      duration_ms: Date.now() - start,
    });
    throw error;
  }
}

function normalizeContext(context: LogContext) {
  return scrubSensitive({
    route: context.route,
    user_id: context.user_id ?? context.userId ?? "anonymous",
    action: context.action,
    duration_ms: context.duration_ms,
    status_code: context.status_code ?? context.status,
    error_id: context.error_id,
    trace_id: context.trace_id,
    ...context,
    userId: undefined,
    status: undefined,
  }) as Record<string, unknown>;
}
