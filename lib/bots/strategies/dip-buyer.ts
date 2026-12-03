import type { BotContext, Signal } from "@/lib/bots/types";

export async function evaluate(context: BotContext): Promise<Signal[]> {
  const position = context.positions.find((item) => item.symbol === "SPY");
  const price = context.marketData.prices.SPY ?? 0;
  const dailyChange = context.marketData.changes.SPY ?? 0;
  if (position) {
    const gain = position.avgEntryPrice > 0 ? (price - position.avgEntryPrice) / position.avgEntryPrice : 0;
    const daysHeld = (Date.now() - position.openedAt) / 86_400_000;
    if (gain >= 0.05 || daysHeld > 14) return [{ action: "sell", symbol: "SPY", qty: position.qty, reason: "Dip trade hit profit target or aged out." }];
  }
  if (!position && dailyChange < -0.02) {
    return [{ action: "buy", symbol: "SPY", notional: context.equity * 0.25, reason: "SPY daily return is worse than -2%." }];
  }
  return [];
}

export function describe() {
  return "Buys SPY after -2% days and exits after +5% or two weeks.";
}

export function schedule() {
  return "daily" as const;
}

export function runTime() {
  return "15:50";
}
