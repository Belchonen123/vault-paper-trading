import type { BotContext, Signal } from "@/lib/bots/types";

export async function evaluate(context: BotContext): Promise<Signal[]> {
  const amount = Math.min(200, context.cash);
  if (amount < 25) return [];
  return [{ action: "buy", symbol: "VOO", notional: amount, reason: "Weekly dollar-cost averaging allocation." }];
}

export function describe() {
  return "Buys $200 of VOO every Monday and holds.";
}

export function schedule() {
  return "weekly" as const;
}

export function runTime() {
  return "09:35";
}
