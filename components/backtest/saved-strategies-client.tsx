"use client";

import Link from "next/link";
import { GitCompareArrows, Play, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast-provider";
import type { BacktestConfig, BacktestResult, StrategyType } from "@/lib/backtest/types";

type SavedStrategy = {
  _id: string;
  name: string;
  strategyType: string;
  params: Record<string, unknown>;
  symbol: string;
  initialCapital: number;
  createdAt: number;
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function SavedStrategiesClient({ initialStrategies }: { initialStrategies: SavedStrategy[] }) {
  const [strategies, setStrategies] = useState(initialStrategies);
  const [results, setResults] = useState<BacktestResult[]>([]);
  const [runningId, setRunningId] = useState<string | null>(null);
  const defaultRange = useMemo(() => ({
    start: dateYearsAgo(5),
    end: new Date().toISOString().slice(0, 10),
  }), []);

  async function rerun(strategy: SavedStrategy) {
    setRunningId(strategy._id);
    try {
      const config: BacktestConfig = {
        strategy: strategy.strategyType as StrategyType,
        symbol: strategy.symbol,
        start_date: defaultRange.start,
        end_date: defaultRange.end,
        initial_capital: strategy.initialCapital,
        params: strategy.params,
      };
      const response = await fetch("/api/backtest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (!response.ok) throw new Error("Backtest failed.");
      const result = (await response.json()) as BacktestResult;
      setResults((current) => [result, ...current.filter((item) => item.config.strategy !== result.config.strategy || item.config.symbol !== result.config.symbol)].slice(0, 2));
    } catch (error) {
      showToast("Backtest failed", error instanceof Error ? error.message : "Try again.");
    } finally {
      setRunningId(null);
    }
  }

  return (
    <main className="min-h-screen bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-primary">Backtesting</p>
            <h1 className="mt-2 text-4xl font-semibold text-white">Saved strategies</h1>
            <p className="mt-2 text-muted-foreground">Rerun saved templates against the latest historical bars or compare two results.</p>
          </div>
          <Link className="text-sm font-medium text-primary" href="/dashboard/backtest">New backtest</Link>
        </header>

        {strategies.length === 0 ? (
          <section className="flex min-h-72 flex-col items-center justify-center rounded-lg border border-border bg-card px-6 text-center">
            <GitCompareArrows className="h-8 w-8 text-primary" />
            <h2 className="mt-4 text-xl font-semibold text-white">No saved strategies yet</h2>
            <p className="mt-2 max-w-md text-muted-foreground">Run a backtest, save the template, then come back here to rerun or compare it.</p>
            <Link className="mt-5 inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground" href="/dashboard/backtest">
              Create strategy
            </Link>
          </section>
        ) : (
          <section className="rounded-lg border border-border bg-card">
            <div className="divide-y divide-border">
              {strategies.map((strategy) => (
                <div key={strategy._id} className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <h2 className="text-lg font-semibold text-white">{strategy.name}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {strategy.symbol} · {strategy.strategyType} · {money.format(strategy.initialCapital)} · saved {new Date(strategy.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button disabled={runningId === strategy._id} onClick={() => void rerun(strategy)}>
                      <Play className="h-4 w-4" />
                      {runningId === strategy._id ? "Running" : "Run"}
                    </Button>
                    <Button variant="outline" onClick={() => setStrategies((current) => current.filter((item) => item._id !== strategy._id))}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {results.length > 0 ? (
          <section className="rounded-lg border border-border bg-card p-5">
            <h2 className="text-xl font-semibold text-white">Comparison</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {results.map((result) => (
                <div key={`${result.config.symbol}-${result.config.strategy}`} className="rounded-lg border border-border bg-background p-4">
                  <p className="font-semibold text-white">{result.config.symbol} · {result.config.strategy}</p>
                  <p className="mt-2 text-2xl font-semibold text-primary">{percent.format(result.total_return)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{money.format(result.final_equity)} final equity · {result.trades.length} trades</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}

function dateYearsAgo(years: number) {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return date.toISOString().slice(0, 10);
}
