import type { BotContext, Signal } from "@/lib/bots/types";

export async function evaluate(context: BotContext): Promise<Signal[]> {
  if (context.positions.some((position) => position.symbol === "SPY")) return [];
  return [{ action: "buy", symbol: "SPY", notional: context.cash * 0.99, reason: "Initial benchmark allocation into SPY." }];
}

export function describe() {
  return "Buys SPY with available cash on day one and holds indefinitely as the benchmark.";
}

export function schedule() {
  return "daily" as const;
}

export function runTime() {
  return "09:35";
}
