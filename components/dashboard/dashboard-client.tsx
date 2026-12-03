"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, Bell, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { AssetToggle } from "@/components/asset-toggle";
import { BriefingWidget } from "@/components/briefings/briefing-widget";
import { PortfolioChart } from "@/components/dashboard/portfolio-chart";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { PageTransition } from "@/components/navigation/page-transition";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import { WatchlistSection } from "@/components/watchlists/watchlist-section";
import type { DashboardSnapshot } from "@/lib/dashboard-data";
import type { DemoWatchlist } from "@/lib/demo/generator";
import type { PortfolioRange } from "@/lib/alpaca/client";
import { formatAssetPrice, toRouteSymbol } from "@/lib/assets";
import { identifyProductUser } from "@/lib/observability/client-events";
import { equityBucket } from "@/lib/observability/equity-bucket";
import { useCryptoRealtimeStatus, useRealtimeStatus } from "@/lib/realtime/realtime-context";
import { cn } from "@/lib/utils";

type DashboardClientProps = {
  initialSnapshot: DashboardSnapshot;
  demoMode?: boolean;
  demoWatchlists?: DemoWatchlist[];
  demoOrdersLink?: string;
};

type SortKey =
  | "symbol"
  | "qty"
  | "avgEntryPrice"
  | "currentPrice"
  | "marketValue"
  | "todayPl"
  | "totalPl";

const ranges: PortfolioRange[] = ["1D", "1W", "1M", "3M", "1Y", "ALL"];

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

const numberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 4,
});

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-3 text-2xl font-semibold text-white">{value}</p>
      {detail ? <p className="mt-2 text-sm text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

function AllocationChart({ allocation }: { allocation: DashboardSnapshot["allocation"] }) {
  const total = allocation.stocksValue + allocation.cryptoValue + allocation.cashValue;
  const stocks = total > 0 ? (allocation.stocksValue / total) * 100 : 0;
  const crypto = total > 0 ? (allocation.cryptoValue / total) * 100 : 0;
  const cash = Math.max(0, 100 - stocks - crypto);
  const gradient = `conic-gradient(#00C805 0 ${stocks}%, #60A5FA ${stocks}% ${stocks + crypto}%, #9CA3AF ${stocks + crypto}% 100%)`;

  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">Portfolio allocation</h2>
          <p className="mt-1 text-sm text-muted-foreground">Stocks vs crypto vs cash.</p>
        </div>
        <div className="flex items-center gap-5">
          <div className="h-28 w-28 rounded-full border border-border" style={{ background: gradient }} />
          <div className="space-y-2 text-sm">
            <AllocationLegend color="bg-primary" label="Stocks" value={stocks} />
            <AllocationLegend color="bg-[#60A5FA]" label="Crypto" value={crypto} />
            <AllocationLegend color="bg-muted-foreground" label="Cash" value={cash} />
          </div>
        </div>
      </div>
    </section>
  );
}

function AllocationLegend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 text-muted-foreground">
      <span className={cn("h-2.5 w-2.5 rounded-full", color)} />
      <span className="min-w-14">{label}</span>
      <span className="font-medium text-white">{value.toFixed(1)}%</span>
    </div>
  );
}

function signedCurrency(value: number) {
  const formatted = currencyFormatter.format(Math.abs(value));

  return `${value >= 0 ? "+" : "-"}${formatted}`;
}

function pnlClass(value: number) {
  return value >= 0 ? "text-[#00C805]" : "text-[#FF5000]";
}

function getPositionHref(position: DashboardSnapshot["positions"][number], demoMode = false) {
  const prefix = demoMode ? "/demo" : "";
  if (position.assetClass === "options" && position.option) {
    return `${prefix}/stocks/${toRouteSymbol(position.option.underlying)}/options?contract=${encodeURIComponent(position.symbol)}`;
  }

  return `${prefix}/stocks/${toRouteSymbol(position.symbol)}`;
}

function getCloseHref(position: DashboardSnapshot["positions"][number], demoMode = false) {
  const prefix = demoMode ? "/demo" : "";
  if (position.assetClass === "options" && position.option) {
    return `${prefix}/stocks/${toRouteSymbol(position.option.underlying)}/options?contract=${encodeURIComponent(position.symbol)}&side=sell`;
  }

  return getPositionHref(position, demoMode);
}

function positionQuantityLabel(position: DashboardSnapshot["positions"][number]) {
  if (position.assetClass === "options") {
    return `${numberFormatter.format(position.qty)} contract${Math.abs(position.qty) === 1 ? "" : "s"}`;
  }

  return `${numberFormatter.format(position.qty)} ${position.assetClass === "crypto" ? "coins" : "shares"}`;
}

function optionSubtitle(position: DashboardSnapshot["positions"][number]) {
  if (!position.option) {
    return null;
  }

  const expiration = new Date(`${position.option.expiration}T00:00:00`);
  const days = Math.ceil((expiration.getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000);

  return `${position.option.type.toUpperCase()} ${currencyFormatter.format(position.option.strike)} · expires ${days >= 0 ? `in ${days}d` : "expired"}`;
}

function StatusBanner({
  tone,
  title,
  body,
  action,
}: {
  tone: "warning" | "danger" | "info";
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between",
        tone === "warning" ? "border-[#FFB020]/30 bg-[#FFB020]/10" : "",
        tone === "danger" ? "border-[#FF5000]/30 bg-[#FF5000]/10" : "",
        tone === "info" ? "border-border bg-card" : "",
      )}
    >
      <div>
        <p className="font-semibold text-white">{title}</p>
        {body ? <p className="mt-1 text-sm text-muted-foreground">{body}</p> : null}
      </div>
      {action}
    </div>
  );
}

function ConnectionIndicator({ assetClass }: { assetClass: DashboardSnapshot["assetClass"] }) {
  const stockStatus = useRealtimeStatus();
  const cryptoStatus = useCryptoRealtimeStatus();
  const [hasMounted, setHasMounted] = useState(false);
  const status = hasMounted ? (assetClass === "crypto" ? cryptoStatus : stockStatus) : "connecting";

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const label =
    status === "live"
      ? "Live"
      : status === "connecting"
        ? "Connecting"
        : status === "reconnecting"
          ? "Reconnecting"
          : status === "delayed"
            ? "Delayed"
            : "Offline";

  return (
    <div className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground">
      <span
        className={cn(
          "h-2.5 w-2.5 rounded-full",
          status === "live" ? "bg-primary shadow-[0_0_12px_rgba(0,200,5,0.65)]" : "",
          status === "connecting" || status === "reconnecting" || status === "delayed"
            ? "bg-[#FFB020]"
            : "",
          status === "offline" ? "bg-[#FF5000]" : "",
        )}
      />
      {label}
    </div>
  );
}

function DemoNotificationPill() {
  return (
    <Link
      className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition hover:text-white active:scale-[0.97]"
      href="/demo/stocks/AAPL"
      aria-label="Demo alerts"
    >
      <Bell className="h-4 w-4" />
      <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
    </Link>
  );
}

function DemoAssetPill({ assetClass }: { assetClass: DashboardSnapshot["assetClass"] }) {
  return (
    <div className="hidden min-h-11 items-center rounded-full border border-border bg-card p-1 text-xs font-medium sm:inline-flex">
      <Link
        className={cn(
          "rounded-full px-3 py-2 transition active:scale-[0.97]",
          assetClass !== "crypto" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white",
        )}
        href="/demo"
      >
        Stocks
      </Link>
      <Link
        className={cn(
          "rounded-full px-3 py-2 transition active:scale-[0.97]",
          assetClass === "crypto" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white",
        )}
        href="/demo?asset=crypto"
      >
        Crypto
      </Link>
    </div>
  );
}

function SortButton({
  label,
  column,
  sortKey,
  sortDirection,
  onSort,
}: {
  label: string;
  column: SortKey;
  sortKey: SortKey;
  sortDirection: "asc" | "desc";
  onSort: (key: SortKey) => void;
}) {
  return (
    <button
      className="touch-hit inline-flex items-center gap-1 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground transition hover:text-white active:scale-[0.97]"
      type="button"
      onClick={() => onSort(column)}
    >
      {label}
      <ArrowUpDown
        className={cn(
          "h-3.5 w-3.5",
          sortKey === column && sortDirection === "asc" ? "rotate-180 text-white" : "",
          sortKey === column && sortDirection === "desc" ? "text-white" : "",
        )}
      />
    </button>
  );
}

export function DashboardClient({ initialSnapshot, demoMode = false, demoWatchlists = [], demoOrdersLink = "/dashboard/orders" }: DashboardClientProps) {
  const searchParams = useSearchParams();
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [range, setRange] = useState<PortfolioRange>(initialSnapshot.range);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("marketValue");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");

  const todaysChange = snapshot.account.equity - snapshot.account.lastEquity;
  const todaysChangePercent =
    snapshot.account.lastEquity > 0 ? todaysChange / snapshot.account.lastEquity : 0;
  const isUp = todaysChange >= 0;
  const updatedLabel = hasMounted ? new Date(snapshot.updatedAt).toLocaleTimeString() : "--";

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const refresh = useCallback(async (nextRange = range) => {
    const simulate = searchParams?.get("simulate");
    const asset = searchParams?.get("asset") ?? snapshot.assetClass;
    const params = new URLSearchParams({ range: nextRange });

    if (simulate) {
      params.set("simulate", simulate);
    }
    if (asset) {
      params.set("asset", asset);
    }

    setIsRefreshing(true);
    try {
      const response = await fetch(`${demoMode ? "/api/demo/dashboard" : "/api/dashboard"}?${params.toString()}`, {
        cache: "no-store",
      });

      if (response.ok) {
        setSnapshot((await response.json()) as DashboardSnapshot);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [demoMode, range, searchParams, snapshot.assetClass]);

  useEffect(() => {
    identifyProductUser(demoMode ? "demo-visitor" : "paper-user", {
      account_type: "free",
      positions_count: snapshot.positions.length,
      total_equity_bucket: equityBucket(snapshot.account.equity),
    });
  }, [demoMode, snapshot.account.equity, snapshot.positions.length]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh(range);
      }
    }, 60000);

    return () => window.clearInterval(interval);
  }, [range, refresh]);

  function handleRangeChange(nextRange: PortfolioRange) {
    setRange(nextRange);
    void refresh(nextRange);
  }

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(key);
    setSortDirection("desc");
  }

  const sortedPositions = useMemo(() => {
    return [...snapshot.positions].sort((left, right) => {
      const leftValue = left[sortKey];
      const rightValue = right[sortKey];
      const comparison =
        typeof leftValue === "string"
          ? leftValue.localeCompare(String(rightValue))
          : Number(leftValue) - Number(rightValue);

      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [snapshot.positions, sortDirection, sortKey]);

  return (
    <PageTransition>
      <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 sm:gap-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">Trading mode</p>
              <h1 className="mt-1 text-2xl font-semibold text-white">
                {snapshot.assetClass === "crypto" ? "Crypto" : "Stocks"}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              {demoMode ? <DemoNotificationPill /> : <NotificationCenter />}
              <Link
                className="hidden min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition hover:text-white active:scale-[0.97] sm:inline-flex"
                href={demoMode ? "/demo/analytics" : "/dashboard/analytics"}
              >
                Analytics
              </Link>
              <Link
                className="hidden min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition hover:text-white active:scale-[0.97] sm:inline-flex"
                href={demoMode ? "/demo/assistant" : "/dashboard/assistant"}
              >
                Assistant
              </Link>
              {!demoMode ? (
                <Link
                  className="hidden min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition hover:text-white active:scale-[0.97] lg:inline-flex"
                  href="/dashboard/briefing"
                >
                  Briefing
                </Link>
              ) : null}
              {!demoMode ? (
                <Link
                  className="hidden min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition hover:text-white active:scale-[0.97] xl:inline-flex"
                  href="/dashboard/backtest"
                >
                  Backtest
                </Link>
              ) : null}
              {!demoMode ? (
                <Link
                  className="hidden min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition hover:text-white active:scale-[0.97] xl:inline-flex"
                  href="/dashboard/automations"
                >
                  Automations
                </Link>
              ) : null}
              {!demoMode ? (
                <Link
                  className="hidden min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition hover:text-white active:scale-[0.97] md:inline-flex"
                  href="/dashboard/autopilot"
                >
                  Autopilot
                </Link>
              ) : null}
              <ConnectionIndicator assetClass={snapshot.assetClass} />
              {demoMode ? <DemoAssetPill assetClass={snapshot.assetClass} /> : <AssetToggle />}
            </div>
          </div>
          {!snapshot.market.isOpen && snapshot.assetClass !== "crypto" ? (
            <StatusBanner
              tone="warning"
              title={`Market closed. Opens ${snapshot.market.nextOpenLabel}.`}
              body="Live prices are shown as last close until the next regular session."
            />
          ) : null}
          {snapshot.alpaca.status === "down" ? (
            <StatusBanner
              tone="danger"
              title="Alpaca is temporarily unavailable"
              body="Cached data is still viewable and navigation remains available."
              action={<Button onClick={() => void refresh(range)}>Retry</Button>}
            />
          ) : null}
          {snapshot.alpaca.status === "invalid_keys" ? (
            <StatusBanner
              tone="danger"
              title="Alpaca connection failed. Check your API keys."
              body="Portfolio data may be stale until the connection is repaired."
              action={<Link className="text-sm font-semibold text-primary" href="/profile">Settings</Link>}
            />
          ) : null}
          {snapshot.alpaca.status === "rate_limited" ? (
            <StatusBanner
              tone="info"
              title="Slowing down to respect API limits"
              body="Requests are queued and retried with backoff."
            />
          ) : null}
          {!demoMode ? <BriefingWidget /> : null}
          <section className="relative overflow-hidden rounded-lg border border-border bg-card px-4 py-8 text-center sm:px-6 sm:py-10">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(0,200,5,0.12),transparent_36%)]" />
            <div className="relative">
              <p className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground sm:text-sm sm:tracking-[0.28em]">
                Total portfolio value
              </p>
              <h1 className="mt-4 text-4xl font-semibold tracking-normal text-white sm:mt-5 sm:text-7xl">
                <AnimatedNumber
                  value={snapshot.account.equity}
                  format={(value) => currencyFormatter.format(value)}
                  className="tabular-nums"
                />
              </h1>
              <div className={cn("mt-4 inline-flex items-center gap-2 text-base font-medium sm:text-lg", pnlClass(todaysChange))}>
                {isUp ? <ArrowUp className="h-5 w-5" /> : <ArrowDown className="h-5 w-5" />}
                <span>
                  <AnimatedNumber value={todaysChange} format={signedCurrency} className="tabular-nums" /> (
                  <AnimatedNumber
                    value={todaysChangePercent}
                    format={(value) => percentFormatter.format(value)}
                    className="tabular-nums"
                  />
                  ) today
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">Portfolio history</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Updated {updatedLabel}
                </p>
              </div>
              <div className="grid grid-cols-6 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
                {ranges.map((item) => (
                  <Button
                    key={item}
                    type="button"
                    size="sm"
                    variant={range === item ? "default" : "outline"}
                    className={cn("px-2", range === item ? "bg-primary text-primary-foreground" : "bg-transparent")}
                    onClick={() => handleRangeChange(item)}
                  >
                    {item}
                  </Button>
                ))}
              </div>
            </div>
            <div className={cn(isRefreshing ? "opacity-70" : "opacity-100", "transition-opacity")}>
              <PortfolioChart points={snapshot.history} />
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-3">
            <StatCard label="Buying Power" value={currencyFormatter.format(snapshot.account.buyingPower)} />
            <StatCard
              label="Crypto Value"
              value={currencyFormatter.format(snapshot.allocation.cryptoValue)}
              detail={`Stocks ${currencyFormatter.format(snapshot.allocation.stocksValue)} | Cash ${currencyFormatter.format(snapshot.allocation.cashValue)}`}
            />
            <StatCard
              label="Day Trade Count"
              value={numberFormatter.format(snapshot.account.dayTradeCount)}
              detail={snapshot.account.patternDayTrader ? "Pattern day trader account" : "Pattern day trader: no"}
            />
          </section>

          <AllocationChart allocation={snapshot.allocation} />

          <section className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-xl font-semibold text-white">Positions</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Sort holdings by price, value, or P&L.
                </p>
              </div>
            </div>

            {sortedPositions.length === 0 ? (
              <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Search className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-white">Place your first trade to get started</h3>
                <p className="mt-2 max-w-md text-muted-foreground">
                  Build a watchlist, open a popular stock, and stage your first paper trade.
                </p>
                <Link
                  href={demoMode ? "/demo/stocks/AAPL" : "/search"}
                  className="mt-5 inline-flex h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Search {snapshot.assetClass === "crypto" ? "crypto" : "stocks"}
                </Link>
              </div>
            ) : (
              <>
                <div className="grid gap-3 p-4 md:hidden">
                  {sortedPositions.map((position) => (
                    <Link
                      key={position.symbol}
                      href={position.assetClass === "options" ? getCloseHref(position, demoMode) : getPositionHref(position, demoMode)}
                      className="rounded-lg border border-border bg-background p-4 transition active:scale-[0.97]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="flex items-center gap-2 font-semibold text-white">
                            {position.assetClass === "crypto" ? <span className="h-2 w-2 animate-pulse rounded-full bg-primary" /> : null}
                            {position.symbol}
                          </p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {optionSubtitle(position) ?? positionQuantityLabel(position)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className={cn("font-semibold", pnlClass(position.dayChange))}>
                            <AnimatedNumber
                              value={position.currentPrice}
                              format={(value) => formatAssetPrice(value, position.assetClass)}
                            />
                          </p>
                          <p className={cn("mt-1 text-sm", pnlClass(position.todayPl))}>
                            <AnimatedNumber value={position.todayPl} format={signedCurrency} /> (
                            <AnimatedNumber
                              value={position.todayPlPercent}
                              format={(value) => percentFormatter.format(value)}
                            />
                            )
                          </p>
                        </div>
                      </div>
                      {position.assetClass === "options" ? (
                        <span className="mt-3 inline-flex min-h-11 items-center justify-center rounded-md border border-border px-3 text-sm font-medium text-white">
                          Close Position
                        </span>
                      ) : null}
                    </Link>
                  ))}
                </div>

                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[980px] border-collapse">
                    <thead className="bg-white/[0.03]">
                      <tr className="border-b border-border">
                        <th className="px-4 py-3 text-left">
                          <SortButton label="Symbol" column="symbol" sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortButton label="Qty" column="qty" sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortButton label="Avg Entry" column="avgEntryPrice" sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortButton label="Current Price" column="currentPrice" sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortButton label="Market Value" column="marketValue" sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortButton label="Today P&L" column="todayPl" sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortButton label="Total P&L" column="totalPl" sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} />
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedPositions.map((position) => (
                        <tr
                          key={position.symbol}
                          className="cursor-pointer border-b border-border transition hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          role="link"
                          tabIndex={0}
                          onClick={() => {
                            window.location.href = getPositionHref(position, demoMode);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              window.location.href = getPositionHref(position, demoMode);
                            }
                          }}
                        >
                          <td className="px-4 py-4 font-semibold text-white">
                            <Link className="flex flex-col" href={getPositionHref(position, demoMode)}>
                              <span className="flex items-center gap-2">
                              {position.assetClass === "crypto" ? <span className="h-2 w-2 animate-pulse rounded-full bg-primary" /> : null}
                              {position.symbol}
                              </span>
                              {optionSubtitle(position) ? (
                                <span className="mt-1 text-xs font-normal text-muted-foreground">{optionSubtitle(position)}</span>
                              ) : null}
                            </Link>
                          </td>
                          <td className="px-4 py-4 text-right text-muted-foreground">{numberFormatter.format(position.qty)}</td>
                          <td className="px-4 py-4 text-right text-muted-foreground">{currencyFormatter.format(position.avgEntryPrice)}</td>
                          <td className={cn("px-4 py-4 text-right font-medium", pnlClass(position.dayChange))}>
                            <AnimatedNumber
                              value={position.currentPrice}
                              format={(value) => formatAssetPrice(value, position.assetClass)}
                            />
                          </td>
                          <td className="px-4 py-4 text-right text-white">{currencyFormatter.format(position.marketValue)}</td>
                          <td className={cn("px-4 py-4 text-right", pnlClass(position.todayPl))}>
                            <AnimatedNumber value={position.todayPl} format={signedCurrency} /> (
                            <AnimatedNumber
                              value={position.todayPlPercent}
                              format={(value) => percentFormatter.format(value)}
                            />
                            )
                          </td>
                          <td className={cn("px-4 py-4 text-right", pnlClass(position.totalPl))}>
                            <AnimatedNumber value={position.totalPl} format={signedCurrency} /> (
                            <AnimatedNumber
                              value={position.totalPlPercent}
                              format={(value) => percentFormatter.format(value)}
                            />
                            )
                            {position.assetClass === "options" ? (
                              <Link
                                className="ml-3 inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm font-medium text-white transition hover:bg-white/[0.04] active:scale-[0.97]"
                                href={getCloseHref(position, demoMode)}
                                onClick={(event) => event.stopPropagation()}
                              >
                                Close
                              </Link>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {demoMode ? <DemoRecentActivity ordersHref={demoOrdersLink} /> : <RecentActivity />}

          {demoMode ? <DemoWatchlists watchlists={demoWatchlists} /> : <WatchlistSection assetClass={snapshot.assetClass} />}
        </div>
      </main>
    </PageTransition>
  );
}

function DemoRecentActivity({ ordersHref }: { ordersHref: string }) {
  const events = [
    "Bought 18 NVDA @ $742.11",
    "Sold 12 TSLA @ $248.62",
    "Bought 0.08 BTC/USD @ $96,420.00",
    "AAPL limit buy open @ $188.00",
    "Sold 10 AMD @ $162.35",
  ];

  return (
    <section className="rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <div>
          <h2 className="text-xl font-semibold text-white">Recent activity</h2>
          <p className="mt-1 text-sm text-muted-foreground">Demo orders and account events.</p>
        </div>
        <Link className="text-sm font-medium text-primary" href={ordersHref}>
          View all activity
        </Link>
      </div>
      <div className="divide-y divide-border">
        {events.map((event, index) => (
          <div key={event} className="px-5 py-3 text-sm text-white">
            {event}<span className="text-muted-foreground"> - {index + 1}h ago</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function DemoWatchlists({ watchlists }: { watchlists: DemoWatchlist[] }) {
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">Watchlists</h2>
          <p className="mt-1 text-sm text-muted-foreground">Seeded demo lists with realistic groupings.</p>
        </div>
        <Link className="text-sm font-medium text-primary" href="/sign-up">
          Save your own
        </Link>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {watchlists.map((watchlist) => (
          <div key={watchlist.id} className="rounded-lg border border-border bg-background p-4">
            <h3 className="font-semibold text-white">{watchlist.name}</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {watchlist.symbols.map((symbol) => (
                <Link key={symbol} href={`/demo/stocks/${toRouteSymbol(symbol)}`} className="rounded-full border border-border px-3 py-1 text-sm text-muted-foreground hover:text-white">
                  {symbol}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
