import type { BacktestParams, BacktestState, StrategySignal } from "@/lib/backtest/types";

export function dcaStrategy(params: BacktestParams, state: BacktestState): StrategySignal {
  const amount = Math.max(1, params.dcaAmount ?? 500);
  const frequency = params.dcaFrequency ?? "monthly";
  const bar = state.bars[state.index];
  const previous = state.bars[state.index - 1];
  const date = new Date(bar.time * 1000);
  const previousDate = previous ? new Date(previous.time * 1000) : null;
  const shouldBuy =
    state.index === 0 ||
    frequency === "daily" ||
    (frequency === "weekly" && (!previousDate || weekKey(date) !== weekKey(previousDate))) ||
    (frequency === "monthly" && (!previousDate || date.getUTCMonth() !== previousDate.getUTCMonth() || date.getUTCFullYear() !== previousDate.getUTCFullYear()));

  if (shouldBuy && state.cash > 0) {
    return {
      action: "buy",
      notional: Math.min(amount, state.cash),
      reason: `${frequency} dollar-cost averaging purchase.`,
    };
  }

  return { action: "hold" };
}

function weekKey(date: Date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  return `${date.getUTCFullYear()}-${Math.floor((date.getTime() - start) / 604_800_000)}`;
}
