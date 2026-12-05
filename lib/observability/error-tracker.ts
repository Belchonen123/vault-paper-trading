/**
 * Stand-in for the error tracker.
 *
 * The Vercel build used `@sentry/nextjs`, which depends on Node and webpack and
 * does not build for ChatGPT Sites (Cloudflare Workers). This keeps the same
 * call sites working: callers keep logging the error themselves (`lib/logger.ts`
 * writes it to the console, which the Site's log viewer collects) and get an id
 * back so log lines can still be correlated. Nothing is sent to a third party. To restore hosted error tracking, implement these two
 * functions with a Workers-compatible client.
 */

type Breadcrumb = {
  category?: string;
  message?: string;
  level?: string;
  data?: Record<string, unknown>;
};

type CaptureContext = {
  tags?: Record<string, unknown>;
  extra?: Record<string, unknown>;
};

function newErrorId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoApi?.randomUUID) {
    return cryptoApi.randomUUID().replace(/-/g, "");
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

/** Records an error and returns an id for correlating log lines. */
export function captureException(error: unknown, context?: CaptureContext): string {
  void error;
  void context;
  return newErrorId();
}

/** No-op: breadcrumbs were only used to enrich hosted error reports. */
export function addBreadcrumb(breadcrumb: Breadcrumb): void {
  void breadcrumb;
}
