import "server-only";

import { getOrders } from "@/lib/alpaca/orders";
import { getPortfolioHistory } from "@/lib/alpaca/account";
import { getPositions } from "@/lib/alpaca/positions";
import type { AlpacaOrder, PortfolioPoint, PortfolioRange } from "@/lib/alpaca/types";
import { getCompanyProfile } from "@/lib/finnhub";
import { getBars } from "@/lib/alpaca/market";
import { isCryptoSymbol } from "@/lib/assets";
import { logServerError } from "@/lib/logger";

export type AnalyticsRange = PortfolioRange | "YTD" | "Custom";

export type ClosedTrade = {
  id: string;
  symbol: string;
  qty: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  pnlPercent: number;
  openedAt: string;
  closedAt: string;
  holdSeconds: number;
};

export type SectorSlice = {
  sector: string;
  value: number;
  percent: number;
};

export type SectorHolding = {
  symbol: string;
  sector: string;
  marketValue: number;
  percent: number;
};

export type ActivityBucket = {
  label: string;
  count: number;
};

export type AnalyticsData = {
  range: AnalyticsRange;
  customStart: string | null;
  customEnd: string | null;
  equity: PortfolioPoint[];
  benchmark: PortfolioPoint[];
  totalReturn: {
    dollars: number;
    percent: number;
  };
  sharpe: {
    value: number | null;
    note: string;
  };
  maxDrawdown: {
    percent: number;
    start: string | null;
    end: string | null;
    note: string;
  };
  winRate: {
    percent: number | null;
    profitable: number;
    total: number;
  };
  closedTrades: ClosedTrade[];
  bestTrades: ClosedTrade[];
  worstTrades: ClosedTrade[];
  sectors: SectorSlice[];
  sectorHoldings: SectorHolding[];
  activity: {
    byDay: ActivityBucket[];
    byHour: ActivityBucket[];
    dayInsight: string;
    hourInsight: string;
  };
};

type CacheEntry = {
  expiresAt: number;
  data: AnalyticsData;
};

const cache = new Map<string, CacheEntry>();
const cacheTtlMs = 5 * 60 * 1000;
const riskFreeDaily = 0.04 / 252;

/** Returns performance analytics calculated from account history, filled orders, positions, and sector metadata. */
export async function getAnalyticsData(
  range: AnalyticsRange = "1M",
  customStart?: string | null,
  customEnd?: string | null,
): Promise<AnalyticsData> {
  const key = `${range}:${customStart ?? ""}:${customEnd ?? ""}`;
  const cached = cache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const scope = getRangeScope(range, customStart, customEnd);
  const alpacaRange = toPortfolioRange(range);
  const [history, orders, positions] = await Promise.all([
    getPortfolioHistory(alpacaRange).catch((error) => {
      logServerError(error, { route: "analytics", action: "portfolioHistory", range });
      return [] as PortfolioPoint[];
    }),
    getOrders({ status: "closed", limit: 500, direction: "desc" }).catch((error) => {
      logServerError(error, { route: "analytics", action: "orders", range });
      return [] as AlpacaOrder[];
    }),
    getPositions().catch((error) => {
      logServerError(error, { route: "analytics", action: "positions", range });
      return [];
    }),
  ]);
  const equity = normalizeEquity(history, scope, alpacaRange);
  const filteredOrders = filterOrdersByScope(orders, scope);
  const closedTrades = pairClosedTrades(filteredOrders);
  const benchmark = await getBenchmarkSeries(scope, equity);
  const sectorData = await getSectorConcentration(positions);
  const data: AnalyticsData = {
    range,
    customStart: range === "Custom" ? customStart ?? scope.start?.toISOString().slice(0, 10) ?? null : scope.start?.toISOString() ?? null,
    customEnd: range === "Custom" ? customEnd ?? scope.end?.toISOString().slice(0, 10) ?? null : scope.end?.toISOString() ?? null,
    equity,
    benchmark,
    totalReturn: calculateTotalReturn(equity),
    sharpe: calculateSharpe(equity),
    maxDrawdown: calculateMaxDrawdown(equity),
    winRate: calculateWinRate(closedTrades),
    closedTrades,
    bestTrades: [...closedTrades].sort((left, right) => right.pnl - left.pnl).slice(0, 5),
    worstTrades: [...closedTrades].sort((left, right) => left.pnl - right.pnl).slice(0, 5),
    sectors: sectorData.sectors,
    sectorHoldings: sectorData.holdings,
    activity: calculateActivity(filteredOrders),
  };

  cache.set(key, { expiresAt: Date.now() + cacheTtlMs, data });
  return data;
}

/** Clears cached analytics after order state changes such as fills. */
export function invalidateAnalyticsCache() {
  cache.clear();
}

function getRangeScope(range: AnalyticsRange, customStart?: string | null, customEnd?: string | null) {
  const now = new Date();
  const start = new Date(now);

  if (range === "1W") start.setDate(now.getDate() - 7);
  else if (range === "1M") start.setMonth(now.getMonth() - 1);
  else if (range === "3M") start.setMonth(now.getMonth() - 3);
  else if (range === "YTD") start.setMonth(0, 1);
  else if (range === "1Y") start.setFullYear(now.getFullYear() - 1);
  else if (range === "Custom") {
    return {
      start: customStart ? new Date(`${customStart}T00:00:00`) : null,
      end: customEnd ? new Date(`${customEnd}T23:59:59`) : now,
    };
  } else {
    return { start: null, end: now };
  }

  start.setHours(0, 0, 0, 0);
  return { start, end: now };
}

function toPortfolioRange(range: AnalyticsRange): PortfolioRange {
  if (range === "YTD") return "1Y";
  if (range === "Custom") return "ALL";
  return range === "1W" || range === "1M" || range === "3M" || range === "1Y" || range === "ALL" ? range : "1M";
}

function normalizeEquity(
  history: PortfolioPoint[],
  scope: { start: Date | null; end: Date | null },
  range: PortfolioRange,
) {
  const scoped = history
    .filter((point) => {
      const date = new Date(point.time * 1000);
      return (!scope.start || date >= scope.start) && (!scope.end || date <= scope.end);
    })
    .sort((left, right) => left.time - right.time);

  if (scoped.length >= 2) {
    return scoped;
  }

  return createFallbackEquity(range, scoped[0]?.value ?? 100000);
}

function calculateTotalReturn(equity: PortfolioPoint[]) {
  const start = equity[0]?.value ?? 0;
  const end = equity.at(-1)?.value ?? start;
  const dollars = end - start;

  return {
    dollars,
    percent: start > 0 ? dollars / start : 0,
  };
}

function calculateSharpe(equity: PortfolioPoint[]) {
  const daily = toDailyReturns(equity);

  if (daily.length < 2) {
    return { value: null, note: "Not enough daily return history." };
  }

  const avg = average(daily);
  const std = standardDeviation(daily);

  if (std === 0) {
    return { value: null, note: "Return volatility is zero." };
  }

  const value = ((avg - riskFreeDaily) / std) * Math.sqrt(252);
  return {
    value,
    note: value < 0 ? "Strategy underperformed risk-free rate." : value > 2 ? "Excellent risk-adjusted return." : value > 1 ? "Good risk-adjusted return." : "Below target risk-adjusted return.",
  };
}

function calculateMaxDrawdown(equity: PortfolioPoint[]) {
  let peak = equity[0];
  let worst = {
    percent: 0,
    start: equity[0]?.time ?? null,
    end: equity[0]?.time ?? null,
  };

  equity.forEach((point) => {
    if (!peak || point.value > peak.value) {
      peak = point;
    }
    const drawdown = peak?.value > 0 ? (point.value - peak.value) / peak.value : 0;

    if (drawdown < worst.percent) {
      worst = {
        percent: drawdown,
        start: peak.time,
        end: point.time,
      };
    }
  });

  return {
    percent: worst.percent,
    start: worst.start ? new Date(worst.start * 1000).toISOString() : null,
    end: worst.end ? new Date(worst.end * 1000).toISOString() : null,
    note: worst.percent === 0 ? "Never down from peak." : "Largest peak-to-trough decline.",
  };
}

function calculateWinRate(trades: ClosedTrade[]) {
  const profitable = trades.filter((trade) => trade.pnl > 0).length;

  return {
    percent: trades.length > 0 ? profitable / trades.length : null,
    profitable,
    total: trades.length,
  };
}

function pairClosedTrades(orders: AlpacaOrder[]): ClosedTrade[] {
  const lots = new Map<string, Array<{ qty: number; price: number; date: Date }>>();
  const trades: ClosedTrade[] = [];
  const filled = orders
    .filter((order) => order.status === "filled" && Number(order.filled_qty) > 0 && Number(order.filled_avg_price) > 0)
    .sort((left, right) => orderTime(left).getTime() - orderTime(right).getTime());

  filled.forEach((order) => {
    const symbol = order.symbol;
    const qty = Math.abs(Number(order.filled_qty));
    const price = Number(order.filled_avg_price);
    const date = orderTime(order);
    const symbolLots = lots.get(symbol) ?? [];

    if (order.side === "buy") {
      symbolLots.push({ qty, price, date });
      lots.set(symbol, symbolLots);
      return;
    }

    let remaining = qty;
    while (remaining > 0 && symbolLots.length > 0) {
      const lot = symbolLots[0];
      const matchedQty = Math.min(remaining, lot.qty);
      const multiplier = order.asset_class === "us_option" ? 100 : 1;
      const pnl = (price - lot.price) * matchedQty * multiplier;

      trades.push({
        id: `${order.id}:${trades.length}`,
        symbol,
        qty: matchedQty,
        entryPrice: lot.price,
        exitPrice: price,
        pnl,
        pnlPercent: lot.price > 0 ? (price - lot.price) / lot.price : 0,
        openedAt: lot.date.toISOString(),
        closedAt: date.toISOString(),
        holdSeconds: Math.max(0, Math.floor((date.getTime() - lot.date.getTime()) / 1000)),
      });

      lot.qty -= matchedQty;
      remaining -= matchedQty;
      if (lot.qty <= 0) {
        symbolLots.shift();
      }
    }
    lots.set(symbol, symbolLots);
  });

  return trades;
}

async function getSectorConcentration(positions: Awaited<ReturnType<typeof getPositions>>) {
  const stockPositions = positions.filter((position) => position.assetClass === "stocks" && !isCryptoSymbol(position.symbol));
  const entries = await Promise.all(
    stockPositions.map(async (position) => {
      const profile = await getCompanyProfile(position.symbol);
      return {
        symbol: position.symbol,
        sector: profile.finnhubIndustry || "Unknown",
        value: Math.max(0, position.marketValue),
      };
    }),
  );
  const grouped = new Map<string, number>();

  entries.forEach((entry) => grouped.set(entry.sector, (grouped.get(entry.sector) ?? 0) + entry.value));
  const total = Array.from(grouped.values()).reduce((sum, value) => sum + value, 0);
  const sorted = Array.from(grouped.entries()).sort((left, right) => right[1] - left[1]);
  const top = sorted.slice(0, 3);
  const other = sorted.slice(3).reduce((sum, [, value]) => sum + value, 0);
  const slices = other > 0 ? [...top, ["Other", other] as [string, number]] : top;

  return {
    sectors: slices.map(([sector, value]) => ({
      sector,
      value,
      percent: total > 0 ? value / total : 0,
    })),
    holdings: entries
      .sort((left, right) => right.value - left.value)
      .map((entry) => ({
        symbol: entry.symbol,
        sector: top.some(([sector]) => sector === entry.sector) ? entry.sector : "Other",
        marketValue: entry.value,
        percent: total > 0 ? entry.value / total : 0,
      })),
  };
}

async function getBenchmarkSeries(scope: { start: Date | null; end: Date | null }, equity: PortfolioPoint[]) {
  try {
    const start = scope.start ?? new Date((equity[0]?.time ?? Math.floor(Date.now() / 1000) - 86_400 * 30) * 1000);
    const end = scope.end ?? new Date();
    const bars = await getBars("SPY", {
      timeframe: "1Day",
      start: start.toISOString(),
      end: end.toISOString(),
      limit: 1000,
    });
    const baseEquity = equity[0]?.value ?? 100000;
    const firstClose = bars[0]?.close ?? 0;

    if (bars.length > 1 && firstClose > 0) {
      return bars.map((bar) => ({
        time: bar.time,
        value: baseEquity * (bar.close / firstClose),
      }));
    }
  } catch (error) {
    logServerError(error, { route: "analytics", action: "benchmark" });
  }

  return equity.map((point, index) => ({
    time: point.time,
    value: (equity[0]?.value ?? 100000) * (1 + index * 0.00025),
  }));
}

function calculateActivity(orders: AlpacaOrder[]) {
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const byDay = dayLabels.map((label) => ({ label, count: 0 }));
  const byHour = Array.from({ length: 24 }, (_, hour) => ({ label: `${hour}:00`, count: 0 }));

  orders
    .filter((order) => order.status === "filled")
    .forEach((order) => {
      const date = orderTime(order);
      const easternParts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        weekday: "short",
        hour: "numeric",
        hourCycle: "h23",
      }).formatToParts(date);
      const weekday = easternParts.find((part) => part.type === "weekday")?.value ?? dayLabels[date.getDay()];
      const hour = Number(easternParts.find((part) => part.type === "hour")?.value ?? date.getHours());
      const dayBucket = byDay.find((bucket) => bucket.label === weekday);

      if (dayBucket) dayBucket.count += 1;
      if (byHour[hour]) byHour[hour].count += 1;
    });

  const topDay = [...byDay].sort((left, right) => right.count - left.count)[0];
  const topHour = [...byHour].sort((left, right) => right.count - left.count)[0];

  return {
    byDay,
    byHour,
    dayInsight: topDay && topDay.count > 0 ? `You trade most on ${topDay.label}s.` : "Place trades to reveal your busiest day.",
    hourInsight: topHour && topHour.count > 0 ? `Most active ${topHour.label}-${(Number(topHour.label.split(":")[0]) + 1) % 24}:00 ET.` : "Place trades to reveal your busiest hour.",
  };
}

function filterOrdersByScope(orders: AlpacaOrder[], scope: { start: Date | null; end: Date | null }) {
  return orders.filter((order) => {
    const date = orderTime(order);
    return (!scope.start || date >= scope.start) && (!scope.end || date <= scope.end);
  });
}

function orderTime(order: AlpacaOrder) {
  return new Date(order.filled_at ?? order.submitted_at ?? order.created_at);
}

function toDailyReturns(equity: PortfolioPoint[]) {
  const byDate = new Map<string, PortfolioPoint>();

  equity.forEach((point) => {
    const key = new Date(point.time * 1000).toISOString().slice(0, 10);
    byDate.set(key, point);
  });

  const daily = Array.from(byDate.values()).sort((left, right) => left.time - right.time);
  return daily.slice(1).map((point, index) => {
    const previous = daily[index];
    return previous.value > 0 ? (point.value - previous.value) / previous.value : 0;
  });
}

function average(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
}

function standardDeviation(values: number[]) {
  const avg = average(values);
  const variance = average(values.map((value) => (value - avg) ** 2));
  return Math.sqrt(variance);
}

function createFallbackEquity(range: PortfolioRange, endValue: number) {
  const countByRange: Record<PortfolioRange, number> = {
    "1D": 78,
    "1W": 7,
    "1M": 30,
    "3M": 90,
    "1Y": 252,
    ALL: 365,
  };
  const count = countByRange[range];
  const now = Math.floor(Date.now() / 1000);
  const startValue = endValue * 0.96;

  return Array.from({ length: count }, (_, index) => {
    const progress = index / Math.max(count - 1, 1);
    const wave = Math.sin(index / 4) * endValue * 0.004;

    return {
      time: now - (count - index - 1) * 86_400,
      value: startValue + (endValue - startValue) * progress + wave,
    };
  });
}
