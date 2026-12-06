import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Code2, ShieldAlert } from "lucide-react";

import { SimulationNotice } from "@/components/bots/simulation-notice";
import { BotEquityChart } from "@/components/bots/bot-equity-chart";
import { getBotDetailData } from "@/lib/bots/data";
import { getBotDefinition } from "@/lib/bots/definitions";
import { GITHUB_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ botSlug: string }> }): Promise<Metadata> {
  const definition = getBotDefinition((await params).botSlug);
  return {
    title: `${definition?.name ?? "Bot"} | Bot Lab`,
    description: definition ? `${definition.description} Simulated demo: generated data, not market results.` : undefined,
  };
}

export default async function BotDetailPage({ params }: { params: Promise<{ botSlug: string }> }) {
  const detail = await getBotDetailData((await params).botSlug);
  const stats = detail.stats;
  const days = Math.max(1, Math.floor((Date.now() - detail.bot.startedAt) / 86_400_000));
  const annualizedOutperformance = ((stats?.totalReturn ?? 0) - ((detail.benchmark.at(-1)?.equity ?? 10_000) - 10_000) / 10_000) * (252 / Math.max(1, days));

  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-white" href="/lab">
          <ArrowLeft className="h-4 w-4" />
          Bot Lab
        </Link>

        <SimulationNotice className="mt-4" />

        <section className="mt-6 rounded-lg border border-border bg-card p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="inline-flex min-h-10 items-center rounded-full border border-primary/30 bg-primary/10 px-3 text-sm font-medium text-primary">{detail.bot.status}</div>
              <h1 className="mt-4 text-4xl font-semibold tracking-normal text-white">{detail.bot.name}</h1>
              <p className="mt-3 max-w-3xl text-muted-foreground">{detail.bot.description}</p>
              <p className="mt-3 text-sm text-muted-foreground">Simulated for {days} days. No orders are placed; not investment advice.</p>
            </div>
            <Link className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold text-white transition hover:bg-white/5" href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
              <Code2 className="h-4 w-4" />
              View source
            </Link>
          </div>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-4 xl:grid-cols-7">
          <Stat label="All-time" value={percent(stats?.totalReturn ?? 0)} tone={(stats?.totalReturn ?? 0) >= 0 ? "good" : "bad"} />
          <Stat label="Sharpe" value={(stats?.sharpeRatio ?? 0).toFixed(2)} />
          <Stat label="Sortino" value={(stats?.sortino ?? 0).toFixed(2)} />
          <Stat label="Max DD" value={percent(stats?.maxDrawdown ?? 0)} tone="bad" />
          <Stat label="Win Rate" value={percent(stats?.winRate ?? 0)} />
          <Stat label="Avg Hold" value={`${(stats?.avgHoldDays ?? 0).toFixed(1)}d`} />
          <Stat label="Trades" value={String(stats?.totalTrades ?? 0)} />
        </section>

        <section className="mt-6 rounded-lg border border-border bg-card p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-white">Equity curve</h2>
              <p className="mt-1 text-sm text-muted-foreground">Simulated equity, overlaid with the simulated buy-and-hold bot.</p>
            </div>
          </div>
          <BotEquityChart snapshots={detail.snapshots} benchmark={detail.benchmark} />
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-[420px_1fr]">
          <div className="rounded-lg border border-border bg-card p-5">
            <ShieldAlert className="h-5 w-5 text-primary" />
            <h2 className="mt-4 text-xl font-semibold text-white">Statistical significance (illustrative)</h2>
            <div className="mt-4 space-y-3 text-sm">
              <Line label="Gap to buy-and-hold bot" value={`${percent(annualizedOutperformance)} per year`} />
              <Line label="T-statistic" value={(stats?.tStatistic ?? 0).toFixed(2)} />
              <Line label="P-value" value={stats?.pValue === undefined ? "n/a" : stats.pValue.toFixed(3)} />
              <Line label="Significance" value={stats?.significanceLabel ?? "Insufficient data"} />
              <Line label="Days observed" value={`${detail.snapshots.length}. Need at least 30 for stable statistics.`} />
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="text-xl font-semibold text-white">Recent simulated trades</h2>
            <div className="mt-4 divide-y divide-border">
              {detail.orders.slice(0, 20).map((order, index) => (
                <div key={`${order.symbol}-${order.submittedAt}-${index}`} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-white">{String(order.side).toUpperCase()} {order.qty.toFixed(2)} {order.symbol}</p>
                    <p className="mt-1 text-muted-foreground">{order.reason}</p>
                  </div>
                  <div className="text-right text-muted-foreground">
                    <p>{currency(order.filledPrice ?? 0)}</p>
                    <p>{new Date(order.submittedAt).toLocaleDateString()}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <details className="rounded-lg border border-border bg-card p-5">
            <summary className="cursor-pointer text-xl font-semibold text-white">How this bot works</summary>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">{detail.bot.description} In this demo the strategy is not evaluated on market data: a scheduled job generates its prices and signals from a formula and keeps the books in Convex. Sending orders to a broker is not built.</p>
          </details>
          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="text-xl font-semibold text-white">Sample backtest figures (generated)</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {detail.backtests.map((test) => (
                <div key={test.period} className="rounded-md border border-border bg-background p-3 text-sm">
                  <p className="font-medium text-white">{test.period}</p>
                  <p className="mt-1 text-muted-foreground">Return {percent(test.totalReturn)} · Sharpe {test.sharpeRatio.toFixed(2)} · DD {percent(test.maxDrawdown)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${tone === "good" ? "text-primary" : tone === "bad" ? "text-[#FF5000]" : "text-white"}`}>{value}</p>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><span className="text-muted-foreground">{label}</span><span className="text-right font-medium text-white">{value}</span></div>;
}

function percent(value: number) {
  return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)}%`;
}

function currency(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}
