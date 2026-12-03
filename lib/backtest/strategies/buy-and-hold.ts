import type { BacktestParams, BacktestState, StrategySignal } from "@/lib/backtest/types";

export function buyAndHoldStrategy(_params: BacktestParams, state: BacktestState): StrategySignal {
  if (state.index === 0 && state.cash > 0) {
    return { action: "buy", notional: state.cash, reason: "Buy on first bar and hold through the test." };
  }

  return { action: "hold" };
}
