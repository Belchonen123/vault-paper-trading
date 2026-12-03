"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Area, AreaChart, Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, Info, PieChartIcon, Search, TrendingDown, Trophy } from "lucide-react";

import { AnalyticsEquityChart } from "@/components/analytics/analytics-equity-chart";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import { useDemoMode } from "@/hooks/use-demo-mode";
import type { AnalyticsData, AnalyticsRange, ClosedTrade } from "@/lib/analytics";
import { toRouteSymbol } from "@/lib/assets";
import { cn } from "@/lib/utils";

type AnalyticsClientProps = {
  data: AnalyticsData;
};

const ranges: AnalyticsRange[] = ["1W", "1M", "3M", "YTD", "1Y", "ALL", "Custom"];
const colors = ["#00C805", "#60A5FA", "#FFB020", "#FF5000", "#9CA3AF"];

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function AnalyticsClient({ data }: AnalyticsClientProps) {
  const router = useRouter();
  const demoMode = useDemoMode();
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const [activityMode, setActivityMode] = useState<"day" | "hour">("day");
  const [customStart, setCustomStart] = useState(data.customStart?.slice(0, 10) ?? "");
  const [customEnd, setCustomEnd] = useState(data.customEnd?.slice(0, 10) ?? "");
  const [mounted, setMounted] = useState(false);
  const selectedSectorData = selectedSector ? data.sectors.find((sector) => sector.sector === selectedSector) : null;
  const filteredHoldings = selectedSector
    ? data.sectorHoldings.filter((holding) => holding.sector === selectedSector)
    : data.sectorHoldings;
  const activityData = activityMode === "day" ? data.activity.byDay : data.activity.byHour;
  const hasEnoughTrades = data.closedTrades.length >= 5;

  useEffect(() => {
    setMounted(true);
  }, []);

  function setRange(range: AnalyticsRange) {
    const params = new URLSearchParams();
    params.set("range", range);
    if (range === "Custom") {
      if (customStart) params.set("start", customStart);
      if (customEnd) params.set("end", customEnd);
    }
    router.push(`${demoMode ? "/demo/analytics" : "/dashboard/analytics"}?${params.toString()}`);
  }

  return (
    <main className="min-h-screen bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Dashboard</p>
            <h1 className="mt-1 text-3xl font-semibold text-white">Performance analytics</h1>
          </div>
          <Link className="text-sm font-medium text-primary" href={demoMode ? "/demo" : "/dashboard"}>
            Back to dashboard
          </Link>
        </header>

        <section className="rounded-lg border border-border bg-card p-3">
          <div className="grid grid-cols-3 gap-1 sm:grid-cols-7">
            {ranges.map((range) => (
              <button
                key={range}
                type="button"
                className={cn(
                  "min-h-11 rounded-md text-sm font-medium transition active:scale-[0.97]",
                  data.range === range ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-background hover:text-white",
                )}
                onClick={() => setRange(range)}
              >
                {range}
              </button>
            ))}
          </div>
          {data.range === "Custom" ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <input
                className="h-11 rounded-md border border-border bg-background px-3 text-white"
                type="date"
                value={customStart}
                onChange={(event) => setCustomStart(event.target.value)}
              />
              <input
                className="h-11 rounded-md border border-border bg-background px-3 text-white"
                type="date"
                value={customEnd}
                onChange={(event) => setCustomEnd(event.target.value)}
              />
              <Button type="button" onClick={() => setRange("Custom")}>Apply</Button>
            </div>
          ) : null}
        </section>

        {!hasEnoughTrades ? (
          <section className="rounded-lg border border-border bg-card p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Search className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">Place at least 5 trades to unlock analytics.</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    You have {data.closedTrades.length} closed trade{data.closedTrades.length === 1 ? "" : "s"} so far. Your equity, sector, and activity views are already available below.
                  </p>
                </div>
              </div>
              <Link className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground" href="/search">
                Find a trade
              </Link>
            </div>
          </section>
        ) : null}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            title="Total Return"
            value={signedCurrency(data.totalReturn.dollars)}
            detail={percentFormatter.format(data.totalReturn.percent)}
            tone={data.totalReturn.dollars >= 0 ? "green" : "red"}
            sparkline={data.equity}
            mounted={mounted}
          />
          <MetricCard
            title="Sharpe Ratio"
            value={data.sharpe.value === null ? "N/A" : data.sharpe.value.toFixed(2)}
            detail={data.sharpe.note}
            tone={data.sharpe.value === null ? "neutral" : data.sharpe.value < 0 ? "red" : data.sharpe.value <= 1 ? "yellow" : "green"}
            tooltip="Risk-adjusted return. Higher is better. >1 is good, >2 is great."
            mounted={mounted}
          />
          <MetricCard
            title="Max Drawdown"
            value={percentFormatter.format(data.maxDrawdown.percent)}
            detail={data.maxDrawdown.start && data.maxDrawdown.end ? `${shortDate(data.maxDrawdown.start)} - ${shortDate(data.maxDrawdown.end)}` : data.maxDrawdown.note}
            tone={data.maxDrawdown.percent === 0 ? "green" : "red"}
            mounted={mounted}
          />
          <MetricCard
            title="Win Rate"
            value={data.winRate.percent === null ? "N/A" : percentFormatter.format(data.winRate.percent)}
            detail={`${data.winRate.profitable} of ${data.winRate.total} trades profitable`}
            tone={(data.winRate.percent ?? 0) >= 0.5 ? "green" : "red"}
            mounted={mounted}
          />
        </section>

        <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-white">Equity curve</h2>
              <p className="mt-1 text-sm text-muted-foreground">Vault account equity compared with SPY over the same range.</p>
            </div>
          </div>
          <AnalyticsEquityChart equity={data.equity} benchmark={data.benchmark} />
        </section>

        <section className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-lg border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-white">Sector concentration</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedSectorData ? `${selectedSectorData.sector} selected.` : "Click a slice to filter by sector."}
                </p>
              </div>
              <PieChartIcon className="h-5 w-5 text-muted-foreground" />
            </div>
            {data.sectors.length === 0 ? (
              <EmptyPanel title="No stock positions yet" body="Open positions will be grouped by Finnhub sector here." />
            ) : (
              <div className="mt-5 h-72">
                {mounted ? <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.sectors}
                      dataKey="value"
                      nameKey="sector"
                      innerRadius={58}
                      outerRadius={104}
                      paddingAngle={2}
                      onClick={(slice) => {
                        const sector = "sector" in slice && typeof slice.sector === "string" ? slice.sector : null;
                        if (sector) {
                          setSelectedSector(sector === selectedSector ? null : sector);
                        }
                      }}
                    >
                      {data.sectors.map((sector, index) => (
                        <Cell key={sector.sector} fill={colors[index % colors.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: "#1A1A1A", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }}
                      formatter={(value, _name, item) => [
                        currencyFormatter.format(Number(value ?? 0)),
                        typeof item.payload?.sector === "string" ? item.payload.sector : "Sector",
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer> : <ChartPlaceholder />}
              </div>
            )}
            <div className="mt-4 space-y-2">
              {data.sectors.map((sector, index) => (
                <button
                  key={sector.sector}
                  type="button"
                  className={cn(
                    "flex min-h-11 w-full items-center justify-between rounded-md px-3 text-sm transition active:scale-[0.97]",
                    selectedSector === sector.sector ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-background hover:text-white",
                  )}
                  onClick={() => setSelectedSector(selectedSector === sector.sector ? null : sector.sector)}
                >
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: colors[index % colors.length] }} />
                    {sector.sector}
                  </span>
                  <span>{percentFormatter.format(sector.percent)}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 overflow-hidden rounded-lg border border-border">
              <div className="grid grid-cols-[1fr_auto_auto] gap-3 border-b border-border bg-background px-3 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <span>Position</span>
                <span>Value</span>
                <span>Weight</span>
              </div>
              {filteredHoldings.length === 0 ? (
                <div className="px-3 py-5 text-center text-sm text-muted-foreground">
                  No positions match this sector yet.
                </div>
              ) : (
                filteredHoldings.map((holding) => (
                  <Link
                    key={holding.symbol}
                    href={`${demoMode ? "/demo" : ""}/stocks/${toRouteSymbol(holding.symbol)}`}
                    className="grid min-h-11 grid-cols-[1fr_auto_auto] gap-3 border-b border-border px-3 py-3 text-sm transition hover:bg-background active:scale-[0.99] last:border-b-0"
                  >
                    <span>
                      <span className="font-semibold text-white">{holding.symbol}</span>
                      <span className="ml-2 text-muted-foreground">{holding.sector}</span>
                    </span>
                    <span className="text-white">{currencyFormatter.format(holding.marketValue)}</span>
                    <span className="text-muted-foreground">{percentFormatter.format(holding.percent)}</span>
                  </Link>
                ))
              )}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">Activity histogram</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {activityMode === "day" ? data.activity.dayInsight : data.activity.hourInsight}
                </p>
              </div>
              <div className="inline-grid h-11 grid-cols-2 rounded-md border border-border bg-background p-1">
                <button
                  type="button"
                  className={cn("rounded px-3 text-sm font-medium", activityMode === "day" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
                  onClick={() => setActivityMode("day")}
                >
                  Day
                </button>
                <button
                  type="button"
                  className={cn("rounded px-3 text-sm font-medium", activityMode === "hour" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
                  onClick={() => setActivityMode("hour")}
                >
                  Hour
                </button>
              </div>
            </div>
            <div className="mt-6 h-80">
              {mounted ? <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activityData}>
                  <XAxis dataKey="label" stroke="#9CA3AF" tickLine={false} axisLine={false} interval={activityMode === "hour" ? 2 : 0} />
                  <YAxis stroke="#9CA3AF" tickLine={false} axisLine={false} allowDecimals={false} width={28} />
                  <Tooltip contentStyle={{ background: "#1A1A1A", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }} />
                  <Bar dataKey="count" fill="#00C805" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer> : <ChartPlaceholder />}
            </div>
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-2">
          <TradeTable demoMode={demoMode} title="Best Trades" icon={<Trophy className="h-5 w-5 text-primary" />} trades={data.bestTrades} empty="Profitable closed trades will appear here." />
          <TradeTable demoMode={demoMode} title="Worst Trades" icon={<TrendingDown className="h-5 w-5 text-[#FF5000]" />} trades={data.worstTrades} empty="Loss-making closed trades will appear here." />
        </section>
      </div>
    </main>
  );
}

function MetricCard({
  title,
  value,
  detail,
  tone,
  tooltip,
  sparkline,
  mounted,
}: {
  title: string;
  value: string;
  detail: string;
  tone: "green" | "red" | "yellow" | "neutral";
  tooltip?: string;
  sparkline?: Array<{ time: number; value: number }>;
  mounted: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{title}</p>
        {tooltip ? (
          <span title={tooltip}>
            <Info className="h-4 w-4 text-muted-foreground" aria-label={tooltip} />
          </span>
        ) : null}
      </div>
      <p className={cn("mt-3 text-2xl font-semibold", toneClass(tone))}>
        {value}
      </p>
      <p className="mt-2 line-clamp-2 min-h-10 text-sm text-muted-foreground">{detail}</p>
      {sparkline ? (
        <div className="mt-3 h-12">
          {mounted ? <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparkline.map((point) => ({ value: point.value }))}>
              <Area type="monotone" dataKey="value" stroke={tone === "red" ? "#FF5000" : "#00C805"} fill={tone === "red" ? "rgba(255,80,0,0.18)" : "rgba(0,200,5,0.18)"} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer> : <ChartPlaceholder />}
        </div>
      ) : null}
    </div>
  );
}

function TradeTable({
  title,
  icon,
  trades,
  empty,
  demoMode,
}: {
  title: string;
  icon: React.ReactNode;
  trades: ClosedTrade[];
  empty: string;
  demoMode: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-5 py-4">
        {icon}
        <h2 className="text-xl font-semibold text-white">{title}</h2>
      </div>
      {trades.length === 0 ? (
        <EmptyPanel title="No closed trades" body={empty} />
      ) : (
        <div className="divide-y divide-border">
          {trades.map((trade) => (
            <Link
              key={trade.id}
              href={`${demoMode ? "/demo" : ""}/stocks/${toRouteSymbol(trade.symbol)}`}
              className="grid gap-2 px-5 py-4 transition hover:bg-white/[0.03] active:scale-[0.99] sm:grid-cols-[1fr_auto]"
            >
              <div>
                <p className="font-semibold text-white">{trade.symbol}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatHold(trade.holdSeconds)} · closed {shortDate(trade.closedAt)}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className={trade.pnl >= 0 ? "font-semibold text-primary" : "font-semibold text-[#FF5000]"}>
                  <AnimatedNumber value={trade.pnl} format={signedCurrency} />
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{percentFormatter.format(trade.pnlPercent)}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyPanel({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center px-5 py-8 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Activity className="h-5 w-5" />
      </div>
      <h3 className="mt-4 font-semibold text-white">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

function ChartPlaceholder() {
  return <div className="h-full w-full rounded-md bg-white/[0.04]" />;
}

function toneClass(tone: "green" | "red" | "yellow" | "neutral") {
  if (tone === "green") return "text-primary";
  if (tone === "red") return "text-[#FF5000]";
  if (tone === "yellow") return "text-[#FFB020]";
  return "text-white";
}

function signedCurrency(value: number) {
  const formatted = currencyFormatter.format(Math.abs(value));
  return `${value >= 0 ? "+" : "-"}${formatted}`;
}

function shortDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(value));
}

function formatHold(seconds: number) {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h`;
  return `${Math.max(1, Math.floor(seconds / 60))}m`;
}
