import "server-only";

import { alpacaTradingFetch, toNumber } from "@/lib/alpaca/client";
import type {
  Account,
  AlpacaAccountResponse,
  AlpacaPortfolioHistoryResponse,
  PortfolioHistoryPeriod,
  PortfolioHistoryTimeframe,
  PortfolioPoint,
  PortfolioRange,
} from "@/lib/alpaca/types";

const historyParams: Record<PortfolioRange, { period: PortfolioHistoryPeriod; timeframe: PortfolioHistoryTimeframe }> = {
  "1D": { period: "1D", timeframe: "5Min" },
  "1W": { period: "1W", timeframe: "15Min" },
  "1M": { period: "1M", timeframe: "1D" },
  "3M": { period: "3M", timeframe: "1D" },
  "1Y": { period: "1A", timeframe: "1D" },
  ALL: { period: "all", timeframe: "1D" },
};

const mockAccount: Account = {
  equity: 100000,
  lastEquity: 98742.38,
  buyingPower: 200000,
  cash: 100000,
  portfolioValue: 100000,
  dayTradeCount: 0,
  patternDayTrader: false,
};

let cachedAccount: Account = mockAccount;
const cachedHistory = new Map<PortfolioRange, PortfolioPoint[]>();

/** Fetches paper account details including cash, equity, buying power, and portfolio value. */
export async function getAccount(): Promise<Account> {
  const account = await alpacaTradingFetch<AlpacaAccountResponse>("/v2/account");
  cachedAccount = {
    equity: toNumber(account.equity),
    lastEquity: toNumber(account.last_equity),
    buyingPower: toNumber(account.buying_power),
    cash: toNumber(account.cash),
    portfolioValue: toNumber(account.portfolio_value),
    dayTradeCount: toNumber(account.daytrade_count),
    patternDayTrader: Boolean(account.pattern_day_trader),
  };

  return cachedAccount;
}

/** Fetches historical account equity for the provided period and timeframe. */
export async function getPortfolioHistory(
  periodOrRange: PortfolioRange | PortfolioHistoryPeriod = "1D",
  timeframe?: PortfolioHistoryTimeframe,
): Promise<PortfolioPoint[]> {
  const normalized =
    periodOrRange in historyParams && !timeframe
      ? historyParams[periodOrRange as PortfolioRange]
      : { period: periodOrRange as PortfolioHistoryPeriod, timeframe: timeframe ?? "1D" };
  const params = new URLSearchParams(normalized);
  const history = await alpacaTradingFetch<AlpacaPortfolioHistoryResponse>(
    `/v2/account/portfolio/history?${params.toString()}`,
  );
  const timestamps = history.timestamp ?? [];
  const equity = history.equity ?? [];
  const points = timestamps
    .map((time, index) => ({
      time,
      value: toNumber(equity[index]),
    }))
    .filter((point) => point.value > 0);

  if (periodOrRange in historyParams) {
    cachedHistory.set(periodOrRange as PortfolioRange, points);
  }

  return points;
}

/** Returns the most recently fetched account, or a safe paper-account fallback. */
export function getCachedAccount() {
  return cachedAccount;
}

/** Returns cached portfolio history for a dashboard range, or generated fallback data. */
export function getCachedHistory(range: PortfolioRange) {
  return cachedHistory.get(range) ?? createMockHistory(range);
}

function createMockHistory(range: PortfolioRange): PortfolioPoint[] {
  const pointsByRange: Record<PortfolioRange, number> = {
    "1D": 78,
    "1W": 84,
    "1M": 90,
    "3M": 90,
    "1Y": 120,
    ALL: 160,
  };
  const stepSeconds: Record<PortfolioRange, number> = {
    "1D": 300,
    "1W": 3600,
    "1M": 10800,
    "3M": 86400,
    "1Y": 86400,
    ALL: 86400,
  };
  const count = pointsByRange[range];
  const now = Math.floor(Date.now() / 1000);
  const startValue = range === "1D" ? 98742.38 : 84000;

  return Array.from({ length: count }, (_, index) => {
    const progress = index / Math.max(count - 1, 1);
    const wave = Math.sin(index / 5) * 420 + Math.cos(index / 11) * 180;
    const trend = range === "1D" ? progress * 1257.62 : progress * 16000;

    return {
      time: now - (count - index - 1) * stepSeconds[range],
      value: Number((startValue + trend + wave).toFixed(2)),
    };
  });
}
