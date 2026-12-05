"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import { useMemo } from "react";

/**
 * `url` comes from the server layout at request time. On ChatGPT Sites the
 * browser bundle is built without the deployment's settings, so the build-time
 * `process.env` value is only a fallback.
 */
export function AppConvexProvider({ children, url }: { children: React.ReactNode; url?: string }) {
  const client = useMemo(() => {
    const convexUrl = url ?? process.env.NEXT_PUBLIC_CONVEX_URL;

    if (!convexUrl) {
      throw new Error("Missing NEXT_PUBLIC_CONVEX_URL.");
    }

    return new ConvexReactClient(convexUrl);
  }, [url]);

  return <ConvexProvider client={client}>{children}</ConvexProvider>;
}
