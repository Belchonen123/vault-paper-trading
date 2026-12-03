import type { BotContext, Signal } from "@/lib/bots/types";

export async function evaluate(context: BotContext): Promise<Signal[]> {
  const vix = context.marketData.prices.VIX ?? 20;
  const target = vix > 25 ? "TLT" : "SPY";
  return [{ action: "rebalance", targetWeights: { [target]: 1 }, reason: `VIX is ${vix.toFixed(1)}, so the bot targets ${target}.` }];
}

export function describe() {
  return "Switches between TLT and SPY depending on whether VIX is above 25.";
}

export function schedule() {
  return "daily" as const;
}

export function runTime() {
  return "10:15";
}
