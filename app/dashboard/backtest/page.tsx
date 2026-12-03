import type { Metadata } from "next";

import { BacktestClient } from "@/components/backtest/backtest-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Backtest | Vault",
  description: "Replay trading strategies against historical market data.",
  robots: { index: false, follow: false },
};

export default function BacktestPage() {
  return <BacktestClient />;
}
