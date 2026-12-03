import { sma } from "@/lib/indicators";
import type { BacktestParams, BacktestState, StrategySignal } from "@/lib/backtest/types";

export function maCrossoverStrategy(params: BacktestParams, state: BacktestState): StrategySignal {
  const shortPeriod = Math.max(2, params.shortPeriod ?? 50);
  const longPeriod = Math.max(shortPeriod + 1, params.longPeriod ?? 200);
  const closes = state.bars.slice(0, state.index + 1).map((bar) => bar.close);
  if (closes.length < longPeriod + 1) return { action: "hold" };

  const short = sma(closes, shortPeriod);
  const long = sma(closes, longPeriod);
  const currentShort = short.at(-1);
  const currentLong = long.at(-1);
  const previousShort = short.at(-2);
  const previousLong = long.at(-2);
  if (
    currentShort === null ||
    currentShort === undefined ||
    currentLong === null ||
    currentLong === undefined ||
    previousShort === null ||
    previousShort === undefined ||
    previousLong === null ||
    previousLong === undefined
  ) {
    return { action: "hold" };
  }

  if (previousShort <= previousLong && currentShort > currentLong && state.cash > 0) {
    return { action: "buy", notional: state.cash, reason: `${shortPeriod}D SMA crossed above ${longPeriod}D SMA.` };
  }

  if (previousShort >= previousLong && currentShort < currentLong && state.positionQty > 0) {
    return { action: "sell", qty: state.positionQty, reason: `${shortPeriod}D SMA crossed below ${longPeriod}D SMA.` };
  }

  return { action: "hold" };
}
