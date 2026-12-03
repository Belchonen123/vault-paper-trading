import type { BotContext, Signal } from "@/lib/bots/types";

const universe = ["SPY", "QQQ", "GLD", "TLT"];

export async function evaluate(context: BotContext): Promise<Signal[]> {
  const ranked = universe
    .map((symbol) => ({ symbol, value: context.marketData.indicators[symbol]?.sixMonthReturn ?? -1 }))
    .sort((left, right) => right.value - left.value);
  const winner = ranked[0];
  if (!winner || winner.value <= 0) return [{ action: "rebalance", targetWeights: {}, reason: "No positive six-month momentum, moving to cash." }];
  return [{ action: "rebalance", targetWeights: { [winner.symbol]: 1 }, reason: `${winner.symbol} has the strongest positive six-month momentum.` }];
}

export function describe() {
  return "Holds the strongest positive six-month asset among SPY, QQQ, GLD, and TLT.";
}

export function schedule() {
  return "monthly" as const;
}

export function runTime() {
  return "10:00";
}
