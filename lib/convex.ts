import { ConvexReactClient } from "convex/react";

let client: ConvexReactClient | null = null;

export function getConvexClient() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;

  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_CONVEX_URL.");
  }

  if (!client) {
    client = new ConvexReactClient(url);
  }

  return client;
}
