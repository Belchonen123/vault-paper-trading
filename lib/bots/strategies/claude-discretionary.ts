import type { BotContext, Signal } from "@/lib/bots/types";

const universe = ["AAPL", "MSFT", "NVDA", "GOOGL", "META", "AMZN", "TSLA", "NFLX", "JPM", "V", "UNH", "JNJ", "XOM", "CAT", "BA", "DIS", "NKE", "MCD", "KO", "WMT"];

export async function evaluate(context: BotContext): Promise<Signal[]> {
  const ranked = universe
    .map((symbol) => ({
      symbol,
      score: (context.marketData.changes[symbol] ?? 0) + ((context.marketData.indicators[symbol]?.threeMonthReturn ?? 0) / 3),
    }))
    .sort((left, right) => right.score - left.score)
    .slice(0, 5);
  return [{
    action: "rebalance",
    targetWeights: Object.fromEntries(ranked.map((item) => [item.symbol, 0.18])),
    reason: "Claude-style discretionary rebalance constrained to top news and price-action scores.",
  }];
}

export function describe() {
  return "Uses news and recent price action to request a constrained JSON rebalance from Claude; this local module mirrors the same guardrails for deterministic previews.";
}

export function schedule() {
  return "daily" as const;
}

export function runTime() {
  return "09:00";
}
