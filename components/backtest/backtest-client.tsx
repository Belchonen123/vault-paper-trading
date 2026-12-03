"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, Download, Save, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";

import { BacktestEquityChart } from "@/components/backtest/backtest-equity-chart";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast-provider";
import type { BacktestConfig, BacktestParams, BacktestResult, StrategyType } from "@/lib/backtest/types";
import { cn } from "@/lib/utils";

const strategyTemplates: Array<{
  type: StrategyType;
  name: string;
  description: string;
  goodFor: string;
}> = [
  { type: "buy-and-hold", name: "Buy and Hold", description: "Buy once on day one and hold through the end.", goodFor: "Benchmarking long-term conviction." },
  { type: "dca", name: "Dollar-Cost Averaging", description: "Invest a fixed amount on a schedule.", goodFor: "Reducing timing risk." },
  { type: "ma-crossover", name: "Moving Average Crossover", description: "Buy when short MA crosses above long MA; sell on bearish cross.", goodFor: "Trend-following markets." },
  { type: "rsi-reversion", name: "RSI Reversion", description: "Buy oversold RSI, sell overbought RSI.", goodFor: "Mean-reverting names." },
  { type: "bollinger-breakout", name: "Bollinger Band Breakout", description: "Buy strength above the upper band, sell weakness below the lower band.", goodFor: "Momentum breakouts." },
];

const defaultParams: Record<StrategyType, BacktestParams> = {
  "buy-and-hold": {},
  dca: { dcaAmount: 500, dcaFrequency: "monthly" },
  "ma-crossover": { shortPeriod: 50, longPeriod: 200 },
  "rsi-reversion": { rsiPeriod: 14, oversold: 30, overbought: 70 },
  "bollinger-breakout": { bollingerPeriod: 20, stdDev: 2 },
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function BacktestClient() {
  const [step, setStep] = useState(1);
  const [strategy, setStrategy] = useState<StrategyType>("buy-and-hold");
  const [symbol, setSymbol] = useState("AAPL");
  const [startDate, setStartDate] = useState(() => dateYearsAgo(5));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [initialCapital, setInitialCapital] = useState(10000);
  const [params, setParams] = useState<BacktestParams>(defaultParams["buy-and-hold"]);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(0);

  const selected = useMemo(() => strategyTemplates.find((template) => template.type === strategy)!, [strategy]);

  async function run() {
    const config: BacktestConfig = {
      strategy,
      symbol,
      start_date: startDate,
      end_date: endDate,
      initial_capital: initialCapital,
      params,
    };
    setIsRunning(true);
    setProgress(15);
    const timer = window.setInterval(() => setProgress((value) => Math.min(92, value + 7)), 250);

    try {
      const response = await fetch("/api/backtest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (!response.ok) throw new Error("Backtest failed.");
      setResult((await response.json()) as BacktestResult);
      setStep(3);
      setProgress(100);
    } catch (error) {
      showToast("Backtest failed", error instanceof Error ? error.message : "Try a shorter date range.");
    } finally {
      window.clearInterval(timer);
      setIsRunning(false);
    }
  }

  async function saveStrategy() {
    const response = await fetch("/api/backtest/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `${symbol} ${selected.name}`,
        strategyType: strategy,
        params,
        symbol,
        initialCapital,
      }),
    });

    showToast(response.ok ? "Strategy saved" : "Could not save", response.ok ? "You can rerun it from Saved Strategies." : "Check Convex configuration.");
  }

  return (
    <main className="min-h-screen bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-primary">Backtesting</p>
            <h1 className="mt-2 text-4xl font-semibold text-white">Replay a strategy before risking paper money</h1>
            <p className="mt-2 max-w-3xl text-muted-foreground">
              Pick a strategy template, tune the assumptions, and compare it against buy-and-hold using historical bars.
            </p>
          </div>
          <Link className="text-sm font-medium text-primary" href="/dashboard/backtest/saved">Saved strategies</Link>
        </header>

        <div className="grid gap-2 rounded-lg border border-border bg-card p-2 sm:grid-cols-3">
          {["Strategy", "Configure", "Results"].map((label, index) => (
            <button
              key={label}
              className={cn("min-h-11 rounded-md text-sm font-medium", step === index + 1 ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
              onClick={() => result || index + 1 < 3 ? setStep(index + 1) : null}
              type="button"
            >
              {index + 1}. {label}
            </button>
          ))}
        </div>

        {step === 1 ? (
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {strategyTemplates.map((template) => (
              <button
                key={template.type}
                className={cn(
                  "rounded-lg border bg-card p-5 text-left transition hover:border-primary/60 active:scale-[0.98]",
                  strategy === template.type ? "border-primary shadow-[0_0_28px_rgba(0,200,5,0.12)]" : "border-border",
                )}
                type="button"
                onClick={() => {
                  setStrategy(template.type);
                  setParams(defaultParams[template.type]);
                }}
              >
                <BarChart3 className="h-6 w-6 text-primary" />
                <h2 className="mt-4 text-lg font-semibold text-white">{template.name}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{template.description}</p>
                <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">Good for</p>
                <p className="mt-1 text-sm text-white">{template.goodFor}</p>
              </button>
            ))}
            <div className="md:col-span-2 xl:col-span-5">
              <Button onClick={() => setStep(2)}>
                Configure {selected.name}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="grid gap-5 lg:grid-cols-[1fr_380px]">
            <div className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-center gap-3">
                <SlidersHorizontal className="h-5 w-5 text-primary" />
                <h2 className="text-xl font-semibold text-white">{selected.name} settings</h2>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label="Symbol" value={symbol} onChange={setSymbol} />
                <Field label="Initial capital" type="number" value={String(initialCapital)} onChange={(value) => setInitialCapital(Number(value))} />
                <Field label="Start date" type="date" value={startDate} onChange={setStartDate} />
                <Field label="End date" type="date" value={endDate} onChange={setEndDate} />
                <StrategyParams strategy={strategy} params={params} setParams={setParams} />
              </div>
              {isRunning ? (
                <div className="mt-5 rounded-lg border border-border bg-background p-4">
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">Fetching bars, replaying signals, and calculating risk metrics.</p>
                </div>
              ) : null}
              <div className="mt-5 flex flex-wrap gap-3">
                <Button disabled={isRunning} onClick={() => void run()}>{isRunning ? "Running..." : "Run Backtest"}</Button>
                <Button variant="outline" onClick={() => setStep(1)}>Change strategy</Button>
              </div>
            </div>
            <aside className="rounded-lg border border-border bg-card p-5">
              <h3 className="text-lg font-semibold text-white">Current setup</h3>
              <dl className="mt-4 space-y-3 text-sm">
                <Row label="Strategy" value={selected.name} />
                <Row label="Symbol" value={symbol.toUpperCase()} />
                <Row label="Capital" value={money.format(initialCapital)} />
                <Row label="Range" value={`${startDate} to ${endDate}`} />
              </dl>
            </aside>
          </section>
        ) : null}

        {step === 3 && result ? (
          <Results result={result} onRunAnother={() => setStep(1)} onSave={() => void saveStrategy()} />
        ) : null}
      </div>
    </main>
  );
}

function Results({ result, onRunAnother, onSave }: { result: BacktestResult; onRunAnother: () => void; onSave: () => void }) {
  const versus = result.total_return - result.buy_hold.total_return;
  return (
    <section className="flex flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Total Return" value={`${money.format(result.total_return_dollars)} / ${percent.format(result.total_return)}`} tone={result.total_return >= 0 ? "green" : "red"} />
        <Stat label="Sharpe Ratio" value={result.sharpe === null ? "N/A" : result.sharpe.toFixed(2)} />
        <Stat label="Max Drawdown" value={percent.format(result.max_drawdown)} tone="red" detail={result.max_drawdown_start ? `${result.max_drawdown_start} - ${result.max_drawdown_end}` : undefined} />
        <Stat label="Win Rate" value={result.win_rate === null ? "N/A" : percent.format(result.win_rate)} />
        <Stat label="Trades" value={String(result.trades.length)} />
        <Stat label="vs Buy & Hold" value={percent.format(versus)} tone={versus >= 0 ? "green" : "red"} />
      </div>
      <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
        <h2 className="text-xl font-semibold text-white">Equity curve</h2>
        <BacktestEquityChart result={result} />
      </section>
      <section className="rounded-lg border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-white">Trade log</h2>
            <p className="mt-1 text-sm text-muted-foreground">Each fill includes slippage-adjusted execution price.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => exportTrades(result)}>
              <Download className="h-4 w-4" />
              CSV
            </Button>
            <Button variant="outline" onClick={onSave}>
              <Save className="h-4 w-4" />
              Save
            </Button>
            <Button onClick={onRunAnother}>Run another</Button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-sm">
            <thead className="bg-white/[0.03] text-muted-foreground">
              <tr>
                {["Date", "Action", "Price", "Quantity", "P&L", "Reason"].map((heading) => (
                  <th key={heading} className="px-4 py-3 text-left font-medium">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.trades.map((trade) => (
                <tr key={trade.id} className="border-t border-border">
                  <td className="px-4 py-3 text-muted-foreground">{trade.date}</td>
                  <td className={cn("px-4 py-3 font-semibold uppercase", trade.action === "buy" ? "text-primary" : "text-[#FF5000]")}>{trade.action}</td>
                  <td className="px-4 py-3 text-white">{money.format(trade.executionPrice)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{trade.quantity.toFixed(4)}</td>
                  <td className={cn("px-4 py-3", (trade.pnl ?? 0) >= 0 ? "text-primary" : "text-[#FF5000]")}>{trade.pnl === undefined ? "--" : money.format(trade.pnl)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{trade.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}

function StrategyParams({ strategy, params, setParams }: { strategy: StrategyType; params: BacktestParams; setParams: (params: BacktestParams) => void }) {
  const update = (key: keyof BacktestParams, value: string | number) => setParams({ ...params, [key]: typeof value === "number" ? value : value });
  if (strategy === "dca") {
    return (
      <>
        <Field label="DCA amount" type="number" value={String(params.dcaAmount ?? 500)} onChange={(value) => update("dcaAmount", Number(value))} />
        <label className="block">
          <span className="text-sm text-muted-foreground">Frequency</span>
          <select className="mt-2 h-11 w-full rounded-md border border-border bg-background px-3 text-white" value={params.dcaFrequency ?? "monthly"} onChange={(event) => update("dcaFrequency", event.target.value)}>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
      </>
    );
  }
  if (strategy === "ma-crossover") {
    return (
      <>
        <Field label="Short MA period" type="number" value={String(params.shortPeriod ?? 50)} onChange={(value) => update("shortPeriod", Number(value))} />
        <Field label="Long MA period" type="number" value={String(params.longPeriod ?? 200)} onChange={(value) => update("longPeriod", Number(value))} />
      </>
    );
  }
  if (strategy === "rsi-reversion") {
    return (
      <>
        <Field label="RSI period" type="number" value={String(params.rsiPeriod ?? 14)} onChange={(value) => update("rsiPeriod", Number(value))} />
        <Field label="Oversold threshold" type="number" value={String(params.oversold ?? 30)} onChange={(value) => update("oversold", Number(value))} />
        <Field label="Overbought threshold" type="number" value={String(params.overbought ?? 70)} onChange={(value) => update("overbought", Number(value))} />
      </>
    );
  }
  if (strategy === "bollinger-breakout") {
    return (
      <>
        <Field label="Bollinger period" type="number" value={String(params.bollingerPeriod ?? 20)} onChange={(value) => update("bollingerPeriod", Number(value))} />
        <Field label="Std dev multiplier" type="number" value={String(params.stdDev ?? 2)} onChange={(value) => update("stdDev", Number(value))} />
      </>
    );
  }
  return null;
}

function Field({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  return (
    <label className="block">
      <span className="text-sm text-muted-foreground">{label}</span>
      <input className="mt-2 h-11 w-full rounded-md border border-border bg-background px-3 text-white outline-none focus:border-primary" type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium text-white">{value}</dd></div>;
}

function Stat({ label, value, tone, detail }: { label: string; value: string; tone?: "green" | "red"; detail?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-2 text-xl font-semibold", tone === "green" ? "text-primary" : tone === "red" ? "text-[#FF5000]" : "text-white")}>{value}</p>
      {detail ? <p className="mt-2 text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

function exportTrades(result: BacktestResult) {
  const rows = [["Date", "Action", "Price", "Quantity", "PnL", "Reason"], ...result.trades.map((trade) => [trade.date, trade.action, String(trade.executionPrice), String(trade.quantity), String(trade.pnl ?? ""), trade.reason])];
  const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${result.config.symbol}-${result.config.strategy}-backtest.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function dateYearsAgo(years: number) {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return date.toISOString().slice(0, 10);
}
