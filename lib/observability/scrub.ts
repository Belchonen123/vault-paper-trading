export function scrubEventPII<T extends { request?: unknown; user?: unknown; contexts?: unknown; extra?: unknown }>(
  event: T,
) {
  return scrubEmails(scrubSecrets(event));
}

export function scrubSecrets<T>(value: T): T {
  if (typeof value === "string") {
    return value
      .replace(/(APCA-API-KEY-ID|APCA-API-SECRET-KEY|api[_-]?key|secret|token|authorization)=?[^&\s"']+/gi, "$1=[REDACTED]")
      .replace(/bearer\s+[a-z0-9._-]+/gi, "Bearer [REDACTED]") as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubSecrets(item)) as T;
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        /key|secret|token|authorization|password|cookie/i.test(key) ? "[REDACTED]" : scrubSecrets(item),
      ]),
    ) as T;
  }

  return value;
}

export function scrubEmails<T>(value: T): T {
  if (process.env.SENTRY_SEND_DEFAULT_PII === "true") {
    return value;
  }

  if (typeof value === "string") {
    return value.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]") as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubEmails(item)) as T;
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        /email/i.test(key) ? "[REDACTED_EMAIL]" : scrubEmails(item),
      ]),
    ) as T;
  }

  return value;
}
