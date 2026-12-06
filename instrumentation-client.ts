import * as Sentry from "@sentry/nextjs";

import { scrubEventPII } from "@/lib/observability/scrub";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1,
  replaysOnErrorSampleRate: 1,
  replaysSessionSampleRate: 0,
  sendDefaultPii: process.env.SENTRY_SEND_DEFAULT_PII === "true",
  beforeSend(event) {
    return scrubEventPII(event);
  },
});

// Next 16 builds with Turbopack, which loads this file (not sentry.client.config.ts).
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
