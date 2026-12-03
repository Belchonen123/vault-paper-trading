import "server-only";

import { PostHog } from "posthog-node";

export type ProductEvent =
  | "signup_completed"
  | "first_trade_placed"
  | "watchlist_created"
  | "alert_set"
  | "assistant_message_sent"
  | "demo_started"
  | "demo_signup_clicked"
  | "subscription_upgraded";

type EventProperties = Record<string, string | number | boolean | null | undefined>;

let posthog: PostHog | null = null;

function getServerPostHog() {
  if (!process.env.POSTHOG_KEY) {
    return null;
  }

  if (!posthog) {
    posthog = new PostHog(process.env.POSTHOG_KEY, {
      host: process.env.POSTHOG_HOST ?? "https://us.i.posthog.com",
      flushAt: 1,
      flushInterval: 0,
    });
  }

  return posthog;
}

export async function trackServerEvent(
  event: ProductEvent,
  distinctId: string,
  properties: EventProperties = {},
) {
  const client = getServerPostHog();
  if (!client) {
    return;
  }

  client.capture({
    distinctId,
    event,
    properties: {
      source: "server",
      ...properties,
    },
  });

  await client.flush();
}
