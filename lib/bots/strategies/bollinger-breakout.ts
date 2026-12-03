import type { BotContext, Signal } from "@/lib/bots/types";

const universe = ["NVDA", "TSLA", "AMD", "AVGO"];

export async function evaluate(context: BotContext): Promise<Signal[]> {
  const signals: Signal[] = [];
  for (const position of context.positions) {
    const price = context.marketData.prices[position.symbol] ?? position.avgEntryPrice;
    const lower = context.marketData.indicators[position.symbol]?.bollingerLower ?? 0;
    const daysHeld = (Date.now() - position.openedAt) / 86_400_000;
    if (universe.includes(position.symbol) && (price < lower || daysHeld > 14)) {
      signals.push({ action: "sell", symbol: position.symbol, qty: position.qty, reason: "Breakout failed or max hold reached." });
    }
  }
  for (const symbol of universe) {
    const price = context.marketData.prices[symbol] ?? 0;
    const upper = context.marketData.indicators[symbol]?.bollingerUpper ?? Number.POSITIVE_INFINITY;
    if (price > upper && !context.positions.some((position) => position.symbol === symbol)) {
      signals.push({ action: "buy", symbol, notional: context.equity * 0.2, reason: `${symbol} closed above its upper Bollinger band.` });
    }
  }
  return signals.slice(0, 3);
}

export function describe() {
  return "Buys high-beta breakouts above the upper Bollinger band and exits failed moves.";
}

export function schedule() {
  return "daily" as const;
}

export function runTime() {
  return "15:35";
}
