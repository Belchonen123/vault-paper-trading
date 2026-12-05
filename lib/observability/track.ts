"use client";

import posthog from "posthog-js";

type TrackProperties = Record<string, string | number | boolean | null | undefined>;

/**
 * Replaces `track` from `@vercel/analytics`, which only works on Vercel.
 * Events go to PostHog when it is configured and are otherwise dropped.
 */
export function track(event: string, properties: TrackProperties = {}) {
  if (posthog.__loaded) {
    posthog.capture(event, properties);
  }
}
