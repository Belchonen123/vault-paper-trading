"use client";

import posthog from "posthog-js";

import { addBreadcrumb } from "@/lib/observability/error-tracker";
import type { ProductEvent } from "@/lib/observability/events";

export function trackProductEvent(
  event: ProductEvent,
  properties: Record<string, string | number | boolean | null | undefined> = {},
) {
  addBreadcrumb({
    category: "user.action",
    message: event,
    level: "info",
    data: properties,
  });

  if (posthog.__loaded) {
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
  if (posthog.__loaded) {
    posthog.identify(userId, properties);
  }
}
