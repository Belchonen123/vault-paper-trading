"use client";

import { track as trackVercel } from "@vercel/analytics";
import * as Sentry from "@sentry/nextjs";
import posthog from "posthog-js";

import type { ProductEvent } from "@/lib/observability/events";

export function trackProductEvent(
  event: ProductEvent,
  properties: Record<string, string | number | boolean | null | undefined> = {},
) {
  Sentry.addBreadcrumb({
    category: "user.action",
    message: event,
    level: "info",
    data: properties,
  });
  trackVercel(event, properties);

  if (process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    posthog.capture(event, properties);
  }
}

export function identifyProductUser(
  userId: string,
  properties: {
    account_type?: "free" | "paid";
    positions_count?: number;
    total_equity_bucket?: string;
  } = {},
) {
  if (process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    posthog.identify(userId, properties);
  }
}
