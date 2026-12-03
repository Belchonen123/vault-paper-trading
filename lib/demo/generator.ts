import type { AnalyticsData } from "@/lib/analytics";
import type { AlpacaOrder, OrderStatus, PortfolioPoint, PortfolioRange, Position } from "@/lib/alpaca/types";
import type { DashboardSnapshot } from "@/lib/dashboard-data";
import type { StockBar, StockTimeframe } from "@/lib/stock-data";

const symbols = ["AAPL", "MSFT", "GOOGL", "TSLA", "NVDA", "AMD", "META", "AMZN", "SPY", "QQQ", "BTC/USD", "ETH/USD"];
const names: Record<string, string> = {
  AAPL: "Apple",
  MSFT: "Microsoft",
  GOOGL: "Alphabet",
  TSLA: "Tesla",
  NVDA: "NVIDIA",
  AMD: "Advanced Micro Devices",
  META: "Meta",
  AMZN: "Amazon",
  SPY: "SPDR S&P 500 ETF",
  QQQ: "Invesco QQQ",
  "BTC/USD": "Bitcoin",
  "ETH/USD": "Ethereum",
};
const sectors: Record<string, string> = {
  AAPL: "Technology",
  MSFT: "Technology",
  GOOGL: "Communication Services",
  TSLA: "Consumer Cyclical",
  NVDA: "Semiconductors",
  AMD: "Semiconductors",
  META: "Communication Services",
  AMZN: "Consumer Cyclical",
  SPY: "ETF",
  QQQ: "ETF",
  "BTC/USD": "Crypto",
  "ETH/USD": "Crypto",
};
const basePrices: Record<string, number> = {
  AAPL: 203.44,
  MSFT: 432.18,
  GOOGL: 174.91,
  TSLA: 248.62,
  NVDA: 918.23,
  AMD: 162.35,
  META: 502.19,
  AMZN: 186.74,
  SPY: 524.88,
  QQQ: 448.62,
  "BTC/USD": 98432.51,
  "ETH/USD": 5224.37,
};

export type DemoWatchlist = {
  id: string;
  name: string;
  symbols: string[];
};

export type DemoData = {
  dashboard: DashboardSnapshot;
  orders: AlpacaOrder[];
  watchlists: DemoWatchlist[];
  alerts: Array<{ symbol: string; condition: string; value: number }>;
  analytics: AnalyticsData;
};

export function getDemoData(range: PortfolioRange = "1M"): DemoData {
  const allHistory = createEquityCurve(183);
  const positions = createPositions();
  const equity = allHistory.at(-1)?.value ?? 128500;
  const cash = 14280.5;
  const orders = createOrders();
  const dashboard: DashboardSnapshot = {
    account: {
      equity,
      lastEquity: equity - 1286.42,
      buyingPower: cash * 2,
      cash,
      portfolioValue: equity,
      dayTradeCount: 1,
      patternDayTrader: false,
    },
    history: scopeHistory(allHistory, range),
    positions,
    range,
    assetClass: "all",
    allocation: {
      stocksValue: positions.filter((p) => p.assetClass === "stocks").reduce((sum, p) => sum + p.marketValue, 0),
      cryptoValue: positions.filter((p) => p.assetClass === "crypto").reduce((sum, p) => sum + p.marketValue, 0),
      cashValue: cash,
    },
    updatedAt: new Date().toISOString(),
    market: {
      isOpen: true,
      nextOpen: new Date().toISOString(),
      nextOpenLabel: "Now",
      timestamp: new Date().toISOString(),
      source: "fallback",
    },
    alpaca: {
      status: "ok",
      message: null,
      isUsingCachedData: false,
    },
  };

  return {
    dashboard,
    orders,
    watchlists: [
      { id: "tech", name: "Tech", symbols: ["AAPL", "MSFT", "GOOGL", "META", "AMZN"] },
      { id: "ai", name: "AI Plays", symbols: ["NVDA", "AMD", "MSFT", "GOOGL"] },
      { id: "crypto", name: "Crypto", symbols: ["BTC/USD", "ETH/USD"] },
    ],
    alerts: [
      { symbol: "AAPL", condition: "above", value: 220 },
      { symbol: "NVDA", condition: "change_percent", value: 5 },
    ],
    analytics: createAnalytics(scopeHistory(allHistory, "ALL"), orders, positions),
  };
}

export function getDemoStock(symbol: string) {
  const normalized = symbol.replace("-", "/").toUpperCase();
  const price = basePrices[normalized] ?? 185;
  const dayChange = seeded(normalized, 7) * 0.06 - 0.025;
  return {
    symbol: normalized,
    name: names[normalized] ?? normalized,
    sector: sectors[normalized] ?? "Technology",
    price,
    dayChange,
    charts: {
      "1D": createBars(normalized, "1D"),
      "1W": createBars(normalized, "1W"),
      "1M": createBars(normalized, "1M"),
      "3M": createBars(normalized, "3M"),
      "1Y": createBars(normalized, "1Y"),
      "5Y": createBars(normalized, "5Y"),
    } satisfies Record<StockTimeframe, StockBar[]>,
  };
}

function createPositions(): Position[] {
  return [
    position("NVDA", 18, 742.11, 918.23),
    position("AAPL", 42, 184.72, 203.44),
    position("MSFT", 24, 396.5, 432.18),
    position("GOOGL", 30, 153.8, 174.91),
    position("AMD", 55, 171.4, 162.35),
    position("TSLA", 18, 269.1, 248.62),
    position("SPY", 35, 498.2, 524.88),
    position("BTC/USD", 0.23, 74250, 98432.51, "crypto"),
    position("ETH/USD", 2.7, 4180, 5224.37, "crypto"),
  ];
}

function position(symbol: string, qty: number, avg: number, current: number, assetClass: "stocks" | "crypto" = "stocks"): Position {
  const marketValue = qty * current;
  const totalPl = (current - avg) * qty;
  const todayPct = seeded(symbol, 3) * 0.05 - 0.018;
  const todayPl = marketValue * todayPct;
  return {
    symbol,
    assetClass,
    qty,
    avgEntryPrice: avg,
    currentPrice: current,
    marketValue,
    todayPl,
    todayPlPercent: todayPct,
    totalPl,
    totalPlPercent: avg > 0 ? (current - avg) / avg : 0,
    dayChange: current * todayPct,
  };
}

function createEquityCurve(days: number): PortfolioPoint[] {
  const now = Math.floor(Date.now() / 1000);
  let value = 100000;
  return Array.from({ length: days }, (_, index) => {
    const trend = 62 + Math.sin(index / 13) * 185;
    const shock = Math.sin(index / 5) * 320 + Math.cos(index / 17) * 210;
    value = Math.max(90000, value + trend + shock * 0.12);
    return { time: now - (days - index - 1) * 86400, value: Number(value.toFixed(2)) };
  });
}

function scopeHistory(history: PortfolioPoint[], range: PortfolioRange) {
  const counts: Record<PortfolioRange, number> = { "1D": 78, "1W": 7, "1M": 30, "3M": 90, "1Y": 183, ALL: 183 };
  if (range === "1D") {
    const base = history.at(-1)?.value ?? 128000;
    const now = Math.floor(Date.now() / 1000);
    return Array.from({ length: 78 }, (_, index) => ({
      time: now - (77 - index) * 300,
      value: base - 1200 + index * 15 + Math.sin(index / 4) * 120,
    }));
  }
  return history.slice(-counts[range]);
}

function createOrders(): AlpacaOrder[] {
  const now = Date.now();
  const orders: AlpacaOrder[] = [];
  for (let i = 0; i < 58; i += 1) {
    const symbol = symbols[i % symbols.length];
    const side = i % 3 === 0 ? "sell" : "buy";
    const price = basePrices[symbol] * (0.82 + seeded(symbol, i) * 0.34);
    const qty = symbol.includes("/") ? Number((0.05 + seeded(symbol, i + 1) * 0.6).toFixed(4)) : Math.floor(2 + seeded(symbol, i + 2) * 30);
    const date = new Date(now - (180 - i * 2.7) * 86400000).toISOString();
    orders.push(order(`demo-filled-${i}`, symbol, side, qty, price, "filled", date));
  }
  orders.unshift(order("demo-open-aapl", "AAPL", "buy", 10, 188, "new", new Date(now - 3600000).toISOString(), "limit"));
  orders.unshift(order("demo-open-nvda", "NVDA", "sell", 3, 960, "new", new Date(now - 7200000).toISOString(), "limit"));
  return orders.sort((a, b) => new Date(b.submitted_at ?? b.created_at).getTime() - new Date(a.submitted_at ?? a.created_at).getTime());
}

function order(id: string, symbol: string, side: "buy" | "sell", qty: number, price: number, status: OrderStatus, date: string, type: "market" | "limit" = "market"): AlpacaOrder {
  return {
    id,
    client_order_id: id,
    created_at: date,
    updated_at: date,
    submitted_at: date,
    filled_at: status === "filled" ? date : null,
    expired_at: null,
    canceled_at: null,
    failed_at: null,
    replaced_at: null,
    replaced_by: null,
    replaces: null,
    asset_id: `asset-${symbol}`,
    symbol,
    asset_class: symbol.includes("/") ? "crypto" : "us_equity",
    notional: null,
    qty: String(qty),
    filled_qty: status === "filled" ? String(qty) : "0",
    filled_avg_price: status === "filled" ? price.toFixed(symbol.includes("/") ? 2 : 2) : null,
    order_class: "",
    order_type: type,
    type,
    side,
    time_in_force: "day",
    limit_price: type === "limit" ? price.toFixed(2) : null,
    stop_price: null,
    status,
    extended_hours: false,
  };
}

function createAnalytics(equity: PortfolioPoint[], orders: AlpacaOrder[], positions: Position[]): AnalyticsData {
  const closedTrades = orders.filter((o) => o.status === "filled" && o.side === "sell").slice(0, 18).map((order, index) => {
    const exit = Number(order.filled_avg_price ?? 0);
    const entry = exit * (0.88 + seeded(order.symbol, index) * 0.24);
    const qty = Number(order.filled_qty);
    const pnl = (exit - entry) * qty;
    return {
      id: `${order.id}-trade`,
      symbol: order.symbol,
      qty,
      entryPrice: entry,
      exitPrice: exit,
      pnl,
      pnlPercent: (exit - entry) / entry,
      openedAt: new Date(new Date(order.filled_at ?? order.created_at).getTime() - (4 + index) * 86400000).toISOString(),
      closedAt: order.filled_at ?? order.created_at,
      holdSeconds: (4 + index) * 86400,
    };
  });
  const start = equity[0].value;
  const end = equity.at(-1)?.value ?? start;
  const bySector = new Map<string, number>();
  positions.forEach((p) => bySector.set(sectors[p.symbol] ?? "Other", (bySector.get(sectors[p.symbol] ?? "Other") ?? 0) + p.marketValue));
  const sectorTotal = Array.from(bySector.values()).reduce((a, b) => a + b, 0);
  const sectorEntries = Array.from(bySector.entries()).sort((a, b) => b[1] - a[1]);
  return {
    range: "1M",
    customStart: null,
    customEnd: null,
    equity: equity.slice(-30),
    benchmark: equity.slice(-30).map((p, i) => ({ time: p.time, value: start * (1 + i * 0.0018) })),
    totalReturn: { dollars: end - start, percent: (end - start) / start },
    sharpe: { value: 1.64, note: "Good risk-adjusted return." },
    maxDrawdown: { percent: -0.064, start: new Date(equity[44].time * 1000).toISOString(), end: new Date(equity[61].time * 1000).toISOString(), note: "Largest peak-to-trough decline." },
    winRate: { percent: closedTrades.filter((t) => t.pnl > 0).length / closedTrades.length, profitable: closedTrades.filter((t) => t.pnl > 0).length, total: closedTrades.length },
    closedTrades,
    bestTrades: [...closedTrades].sort((a, b) => b.pnl - a.pnl).slice(0, 5),
    worstTrades: [...closedTrades].sort((a, b) => a.pnl - b.pnl).slice(0, 5),
    sectors: sectorEntries.map(([sector, value]) => ({ sector, value, percent: value / sectorTotal })),
    sectorHoldings: positions.map((p) => ({ symbol: p.symbol, sector: sectors[p.symbol] ?? "Other", marketValue: p.marketValue, percent: p.marketValue / sectorTotal })),
    activity: {
      byDay: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, i) => ({ label, count: [2, 11, 15, 9, 14, 7, 1][i] })),
      byHour: Array.from({ length: 24 }, (_, hour) => ({ label: `${hour}:00`, count: hour >= 9 && hour <= 15 ? Math.floor(2 + seeded("hour", hour) * 12) : 0 })),
      dayInsight: "You trade most on Tuesdays.",
      hourInsight: "Most active 10:00-11:00 ET.",
    },
  };
}

function createBars(symbol: string, range: StockTimeframe): StockBar[] {
  const count: Record<StockTimeframe, number> = { "1D": 78, "1W": 80, "1M": 30, "3M": 90, "1Y": 252, "5Y": 320 };
  const step: Record<StockTimeframe, number> = { "1D": 300, "1W": 1800, "1M": 86400, "3M": 86400, "1Y": 86400, "5Y": 86400 * 5 };
  const now = Math.floor(Date.now() / 1000);
  let previous = basePrices[symbol] ?? 180;
  return Array.from({ length: count[range] }, (_, index) => {
    const drift = Math.sin(index / 9 + seeded(symbol, 1) * 5) * previous * 0.006 + previous * 0.0008;
    const open = previous;
    const close = Math.max(0.01, open + drift);
    const high = Math.max(open, close) * 1.006;
    const low = Math.min(open, close) * 0.994;
    previous = close;
    return { time: now - (count[range] - index - 1) * step[range], open, high, low, close, volume: Math.round(500000 + seeded(symbol, index) * 5000000) };
  });
}

function seeded(seed: string, salt: number) {
  let hash = 2166136261 + salt;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return ((hash >>> 0) % 10000) / 10000;
}
