/**
 * Small fixed-window rate limiter for public endpoints that cost money or
 * write data. It lives in the memory of one server instance, so on a
 * serverless host it slows a burst from one address rather than enforcing a
 * global cap. The daily quota in Convex stays the real spending limit.
 */
type Window = { count: number; resetAt: number };

const windows = new Map<string, Window>();
const MAX_TRACKED_KEYS = 5000;

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  const current = windows.get(key);

  if (!current || current.resetAt <= now) {
    if (windows.size >= MAX_TRACKED_KEYS) {
      pruneExpired(now);
    }
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return { allowed: true, remaining: limit - current.count, retryAfterSeconds: 0 };
}

/** Best-effort caller address from the proxy headers the host sets. */
export function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function resetRateLimits() {
  windows.clear();
}

function pruneExpired(now: number) {
  windows.forEach((window, key) => {
    if (window.resetAt <= now) windows.delete(key);
  });
  if (windows.size >= MAX_TRACKED_KEYS) {
    windows.clear();
  }
}
