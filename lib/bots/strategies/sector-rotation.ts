import type { BotContext, Signal } from "@/lib/bots/types";

const universe = ["XLK", "XLF", "XLE", "XLV", "XLY", "XLI", "XLP", "XLU", "XLB", "XLRE", "XLC"];

export async function evaluate(context: BotContext): Promise<Signal[]> {
  const winners = universe
    .map((symbol) => ({ symbol, value: context.marketData.indicators[symbol]?.threeMonthReturn ?? -1 }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 3);
  return [{
    action: "rebalance",
    targetWeights: Object.fromEntries(winners.map((winner) => [winner.symbol, 1 / winners.length])),
    reason: `Rotating into ${winners.map((winner) => winner.symbol).join(", ")} based on three-month momentum.`,
  }];
}

export function describe() {
  return "Holds the three strongest sector ETFs by trailing three-month return.";
}

export function schedule() {
  return "monthly" as const;
}

export function runTime() {
  return "10:05";
}
