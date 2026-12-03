"use client";

import { usePathname, useSearchParams } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import posthog from "posthog-js";
import { Suspense, useEffect } from "react";

export function ObservabilityProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_POSTHOG_KEY || posthog.__loaded) {
      return;
    }

    posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
      capture_pageview: false,
      autocapture: true,
      loaded: (client) => {
        client.register({
          app: "vault",
          environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
        });
      },
    });
  }, []);

  return (
    <>
      <Suspense fallback={null}>
        <PageviewTracker />
      </Suspense>
      {children}
    </>
  );
}

function PageviewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) {
      return;
    }

    const query = searchParams?.toString();
    Sentry.addBreadcrumb({
      category: "navigation",
      message: pathname ?? "/",
      level: "info",
      data: { query },
    });
    posthog.capture("$pageview", {
      $current_url: `${window.location.origin}${pathname}${query ? `?${query}` : ""}`,
      route: pathname,
    });
  }, [pathname, searchParams]);

  return null;
}
