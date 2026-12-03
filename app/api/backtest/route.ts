import { NextResponse } from "next/server";

import { getBacktestBars } from "@/lib/backtest/data";
import { runBacktest } from "@/lib/backtest/engine";
import type { BacktestConfig, StrategyType } from "@/lib/backtest/types";
import { logServerError, logInfo } from "@/lib/logger";

export const dynamic = "force-dynamic";

const strategies: StrategyType[] = ["buy-and-hold", "dca", "ma-crossover", "rsi-reversion", "bollinger-breakout"];

export async function POST(request: Request) {
  const started = Date.now();
  try {
    const body = (await request.json().catch(() => ({}))) as Partial<BacktestConfig>;
    const config = normalizeConfig(body);
    const bars = await getBacktestBars(config.symbol, config.start_date, config.end_date);
    const result = runBacktest(config, bars);

    logInfo("backtest_complete", {
      route: "/api/backtest",
      action: "run",
      duration_ms: Date.now() - started,
      status_code: 200,
      symbol: config.symbol,
      strategy: config.strategy,
      bars: bars.length,
    });

    return NextResponse.json(result);
  } catch (error) {
    logServerError(error, { route: "/api/backtest", action: "run", duration_ms: Date.now() - started });
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Backtest failed." },
      { status: 500 },
    );
  }
}

function normalizeConfig(body: Partial<BacktestConfig>): BacktestConfig {
  const strategy = strategies.includes(body.strategy as StrategyType) ? body.strategy as StrategyType : "buy-and-hold";
  const end = body.end_date ?? new Date().toISOString().slice(0, 10);
  const start = body.start_date ?? new Date(Date.now() - 365 * 5 * 86_400_000).toISOString().slice(0, 10);
  const initialCapital = Number(body.initial_capital ?? 10_000);

  return {
    strategy,
    symbol: String(body.symbol ?? "AAPL").trim().toUpperCase(),
    start_date: start,
    end_date: end,
    initial_capital: Number.isFinite(initialCapital) && initialCapital > 0 ? initialCapital : 10_000,
    params: body.params ?? {},
  };
}
