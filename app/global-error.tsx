"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error(error);
  }, [error]);

  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-background text-foreground">
        <main className="flex min-h-screen items-center justify-center px-6">
          <div className="max-w-md text-center">
            <p className="text-sm font-medium uppercase tracking-[0.28em] text-primary">Vault</p>
            <h1 className="mt-4 text-3xl font-semibold text-white">Something went wrong</h1>
            <p className="mt-3 text-muted-foreground">
              The error was captured for review. Try again, and the app will reload this screen.
            </p>
            <button
              className="mt-6 min-h-11 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground transition active:scale-[0.97]"
              type="button"
              onClick={reset}
            >
              Retry
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
