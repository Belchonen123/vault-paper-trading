/**
 * Autopilot experiments: several trading methods run side by side, each with
 * its own small budget ("sleeve"), so their results can be compared on the
 * same market. Every trading day the runner asks each method what it would do
 * today, using the same strategy code as the backtester, and records the
 * answer as a trade in that method's sleeve.
 *
 * This file is pure: no network, no database. The runner in `runner.ts` feeds
 * it market data and saves what it returns.
 */
import type { NormalizedBar } from "@/lib/alpaca/types";
import { bollingerBreakoutStrategy } from "@/lib/backtest/strategies/bollinger";
import { buyAndHoldStrategy } from "@/lib/backtest/strategies/buy-and-hold";
import { dcaStrategy } from "@/lib/backtest/strategies/dca";
import { maCrossoverStrategy } from "@/lib/backtest/strategies/ma-crossover";
import { rsiReversionStrategy } from "@/lib/backtest/strategies/rsi-reversion";
import type { BacktestParams, BacktestState, StrategySignal, StrategyType } from "@/lib/backtest/types";

export type AutopilotMethod = {
  methodId: string;
  label: string;
  strategy: StrategyType;
  symbol: string;
  params: BacktestParams;
  budget: number;
};

export type Sleeve = {
  cash: number;
  qty: number;
  cost: number;
  tradeCount: number;
  lastTradeDate?: string;
};

export type AutopilotOrder = {
  side: "buy" | "sell";
  qty: number;
  price: number;
  notional: number;
  reason: string;
};

export type StepResult = {
  order: AutopilotOrder | null;
  sleeve: Sleeve;
  note: string;
};

export type Guardrails = {
  /** Largest single order, in dollars. */
  maxOrderNotional: number;
  /** Orders smaller than this are skipped (Alpaca rejects fractional dust). */
  minOrderNotional: number;
};

export const DEFAULT_GUARDRAILS: Guardrails = { maxOrderNotional: 2_500, minOrderNotional: 1 };

/** Daily bars the slowest method (a 200-day average) needs, with margin. */
export const BARS_NEEDED = 230;

const strategies: Record<StrategyType, (params: BacktestParams, state: BacktestState) => StrategySignal> = {
  "buy-and-hold": buyAndHoldStrategy,
  dca: dcaStrategy,
  "ma-crossover": maCrossoverStrategy,
  "rsi-reversion": rsiReversionStrategy,
  "bollinger-breakout": bollingerBreakoutStrategy,
};

/**
 * The default experiment: eight methods, including two settings each for the
 * trend and mean-reversion ideas, all on the S&P 500 ETF so they face the
 * same market. Buy and hold is the yardstick the others are measured against.
 */
export const DEFAULT_METHODS: AutopilotMethod[] = [
  { methodId: "hold-spy", label: "Buy and hold", strategy: "buy-and-hold", symbol: "SPY", params: {}, budget: 1_000 },
  { methodId: "dca-weekly-spy", label: "Weekly dollar-cost averaging", strategy: "dca", symbol: "SPY", params: { dcaAmount: 100, dcaFrequency: "weekly" }, budget: 1_000 },
  { methodId: "ma-20-50-spy", label: "Trend: 20/50-day average cross", strategy: "ma-crossover", symbol: "SPY", params: { shortPeriod: 20, longPeriod: 50 }, budget: 1_000 },
  { methodId: "ma-50-200-spy", label: "Trend: 50/200-day average cross", strategy: "ma-crossover", symbol: "SPY", params: { shortPeriod: 50, longPeriod: 200 }, budget: 1_000 },
  { methodId: "rsi-30-70-spy", label: "Mean reversion: RSI 30/70", strategy: "rsi-reversion", symbol: "SPY", params: { rsiPeriod: 14, oversold: 30, overbought: 70 }, budget: 1_000 },
  { methodId: "rsi-40-60-spy", label: "Mean reversion: RSI 40/60", strategy: "rsi-reversion", symbol: "SPY", params: { rsiPeriod: 14, oversold: 40, overbought: 60 }, budget: 1_000 },
  { methodId: "bollinger-20-2-spy", label: "Breakout: Bollinger 20-day, 2 sd", strategy: "bollinger-breakout", symbol: "SPY", params: { bollingerPeriod: 20, stdDev: 2 }, budget: 1_000 },
  { methodId: "bollinger-20-1-spy", label: "Breakout: Bollinger 20-day, 1 sd", strategy: "bollinger-breakout", symbol: "SPY", params: { bollingerPeriod: 20, stdDev: 1 }, budget: 1_000 },
];

export function newSleeve(budget: number): Sleeve {
  return { cash: budget, qty: 0, cost: 0, tradeCount: 0 };
}

/**
 * Asks one method what to do on the latest bar and applies the answer to its
 * sleeve. Never spends more than the sleeve's cash, never sells shares the
 * sleeve does not hold, and caps every order at the guardrail.
 */
export function stepMethod(
  method: AutopilotMethod,
  sleeve: Sleeve,
  bars: NormalizedBar[],
  guardrails: Guardrails = DEFAULT_GUARDRAILS,
): StepResult {
  const usable = bars
    .filter((bar) => Number.isFinite(bar.close) && bar.close > 0)
    .sort((left, right) => left.time - right.time);
  const latest = usable.at(-1);

  if (!latest) {
    return { order: null, sleeve, note: "No market data." };
  }

  const today = isoDate(latest.time);
  if (sleeve.lastTradeDate === today) {
    return { order: null, sleeve, note: "Already traded today." };
  }

  // Buy-and-hold and DCA act on "the first bar of the test". In a live run
  // that is the first day the method runs, so show them only today's bar.
  const firstRun = sleeve.tradeCount === 0 && (method.strategy === "buy-and-hold" || method.strategy === "dca");
  const window = firstRun ? [latest] : usable;
  const state: BacktestState = {
    index: window.length - 1,
    bars: window,
    cash: sleeve.cash,
    positionQty: sleeve.qty,
    positionCost: sleeve.cost,
    lastTradeDate: sleeve.lastTradeDate,
  };

  const signal = strategies[method.strategy](method.params, state);
  const price = latest.close;

  if (signal.action === "buy") {
    const wanted = signal.notional ?? (signal.qty ?? 0) * price;
    const notional = roundCents(Math.min(wanted, sleeve.cash, guardrails.maxOrderNotional));
    if (notional < guardrails.minOrderNotional) {
      return { order: null, sleeve, note: "Buy signal, but no cash left in this method's budget." };
    }

    const qty = notional / price;
    return {
      order: { side: "buy", qty, price, notional, reason: signal.reason ?? "Strategy buy signal." },
      sleeve: {
        cash: roundCents(sleeve.cash - notional),
        qty: sleeve.qty + qty,
        cost: sleeve.cost + notional,
        tradeCount: sleeve.tradeCount + 1,
        lastTradeDate: today,
      },
      note: "Bought.",
    };
  }

  if (signal.action === "sell") {
    const capQty = guardrails.maxOrderNotional / price;
    const qty = Math.min(signal.qty ?? sleeve.qty, sleeve.qty, capQty);
    const notional = roundCents(qty * price);
    if (qty <= 0 || notional < guardrails.minOrderNotional) {
      return { order: null, sleeve, note: "Sell signal, but this method holds nothing." };
    }

    const averageCost = sleeve.qty > 0 ? sleeve.cost / sleeve.qty : 0;
    const remainingQty = sleeve.qty - qty;
    return {
      order: { side: "sell", qty, price, notional, reason: signal.reason ?? "Strategy sell signal." },
      sleeve: {
        cash: roundCents(sleeve.cash + notional),
        qty: remainingQty < 1e-9 ? 0 : remainingQty,
        cost: remainingQty < 1e-9 ? 0 : Math.max(0, sleeve.cost - averageCost * qty),
        tradeCount: sleeve.tradeCount + 1,
        lastTradeDate: today,
      },
      note: "Sold.",
    };
  }

  return { order: null, sleeve, note: "No signal today." };
}

export type LeaderboardRow = {
  methodId: string;
  label: string;
  symbol: string;
  budget: number;
  equity: number;
  totalReturn: number;
  /** Return minus what simply holding the symbol since the start would have made. */
  vsHold: number | null;
  invested: number;
  tradeCount: number;
};

export function leaderboard(
  rows: Array<{ method: AutopilotMethod; sleeve: Sleeve; lastPrice: number | null; startPrice: number | null }>,
): LeaderboardRow[] {
  return rows
    .map(({ method, sleeve, lastPrice, startPrice }) => {
      const price = lastPrice ?? (sleeve.qty > 0 ? sleeve.cost / sleeve.qty : 0);
      const equity = sleeve.cash + sleeve.qty * price;
      const totalReturn = method.budget > 0 ? equity / method.budget - 1 : 0;
      const holdReturn = startPrice && lastPrice ? lastPrice / startPrice - 1 : null;

      return {
        methodId: method.methodId,
        label: method.label,
        symbol: method.symbol,
        budget: method.budget,
        equity,
        totalReturn,
        vsHold: holdReturn === null ? null : totalReturn - holdReturn,
        invested: sleeve.qty * price,
        tradeCount: sleeve.tradeCount,
      };
    })
    .sort((left, right) => right.totalReturn - left.totalReturn);
}

export function isoDate(unixSeconds: number) {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
}

function roundCents(value: number) {
  return Math.round(value * 100) / 100;
}
