import "server-only";

import { ConvexHttpClient } from "convex/browser";

import { api } from "@/convex/_generated/api";
import type { ProductEvent } from "@/lib/observability/events";

export async function recordAdminUsageEvent(
  userId: string,
  event: ProductEvent | "order_placed" | "error_captured",
  properties: Record<string, unknown> = {},
) {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) {
    return;
  }

  const client = new ConvexHttpClient(convexUrl);
  await client.mutation(api.admin.recordUsageEvent, {
    userId,
    event,
    properties,
  }).catch(() => null);
}
