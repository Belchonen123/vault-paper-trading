"use client";

import { usePathname, useSearchParams } from "next/navigation";
import posthog from "posthog-js";
import { Suspense, useEffect } from "react";

import { addBreadcrumb } from "@/lib/observability/error-tracker";

/**
 * The PostHog key and host come from the server layout at request time; the
 * build-time `process.env` values are only a fallback.
 */
export function ObservabilityProvider({
  children,
  posthogKey,
  posthogHost,
}: {
  children: React.ReactNode;
  posthogKey?: string;
  posthogHost?: string;
}) {
  useEffect(() => {
    const key = posthogKey ?? process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key || posthog.__loaded) {
      return;
    }

    posthog.init(key, {
      api_host: posthogHost ?? process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
      capture_pageview: false,
      autocapture: true,
      loaded: (client) => {
        client.register({
          app: "vault",
          environment: process.env.NODE_ENV,
        });
      },
    });
  }, [posthogKey, posthogHost]);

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
    const query = searchParams?.toString();
    addBreadcrumb({
      category: "navigation",
      message: pathname ?? "/",
      level: "info",
      data: { query },
    });
    if (!posthog.__loaded) {
      return;
    }

    posthog.capture("$pageview", {
      $current_url: `${window.location.origin}${pathname}${query ? `?${query}` : ""}`,
      route: pathname,
    });
  }, [pathname, searchParams]);

  return null;
}
