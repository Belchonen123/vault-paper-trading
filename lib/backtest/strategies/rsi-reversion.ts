import { rsi } from "@/lib/indicators";
import type { BacktestParams, BacktestState, StrategySignal } from "@/lib/backtest/types";

export function rsiReversionStrategy(params: BacktestParams, state: BacktestState): StrategySignal {
  const period = Math.max(2, params.rsiPeriod ?? 14);
  const oversold = params.oversold ?? 30;
  const overbought = params.overbought ?? 70;
  const closes = state.bars.slice(0, state.index + 1).map((bar) => bar.close);
  const current = rsi(closes, period).at(-1);

  if (current === null || current === undefined) {
    return { action: "hold" };
  }

  if (current < oversold && state.cash > 0) {
    return { action: "buy", notional: state.cash, reason: `RSI ${current.toFixed(1)} below ${oversold}.` };
  }

  if (current > overbought && state.positionQty > 0) {
    return { action: "sell", qty: state.positionQty, reason: `RSI ${current.toFixed(1)} above ${overbought}.` };
  }

  return { action: "hold" };
}
