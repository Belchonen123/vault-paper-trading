import type { Metadata } from "next";

import { SavedStrategiesClient } from "@/components/backtest/saved-strategies-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Saved Backtests | Vault",
  robots: { index: false, follow: false },
};

export default async function SavedBacktestsPage() {
  const strategies = await fetchSavedStrategies();
  return <SavedStrategiesClient initialStrategies={strategies} />;
}

async function fetchSavedStrategies() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return await fetch(`${baseUrl}/api/backtest/saved`, { cache: "no-store" })
    .then((response) => response.json())
    .then((payload) => payload.strategies ?? [])
    .catch(() => []);
}
