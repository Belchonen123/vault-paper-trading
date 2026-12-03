import { bollingerBands } from "@/lib/indicators";
import type { BacktestParams, BacktestState, StrategySignal } from "@/lib/backtest/types";

export function bollingerBreakoutStrategy(params: BacktestParams, state: BacktestState): StrategySignal {
  const period = Math.max(2, params.bollingerPeriod ?? 20);
  const stdDev = Math.max(0.5, params.stdDev ?? 2);
  const closes = state.bars.slice(0, state.index + 1).map((bar) => bar.close);
  const bands = bollingerBands(closes, period, stdDev).at(-1);
  const close = closes.at(-1) ?? 0;

  if (!bands || bands.upper === null || bands.lower === null) {
    return { action: "hold" };
  }

  if (close > bands.upper && state.cash > 0) {
    return { action: "buy", notional: state.cash, reason: `Close broke above upper Bollinger Band.` };
  }

  if (close < bands.lower && state.positionQty > 0) {
    return { action: "sell", qty: state.positionQty, reason: `Close broke below lower Bollinger Band.` };
  }

  return { action: "hold" };
}
