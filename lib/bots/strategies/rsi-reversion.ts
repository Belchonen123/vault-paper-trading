import type { BotContext, Signal } from "@/lib/bots/types";

const universe = ["AAPL", "MSFT", "GOOGL", "AMZN", "META"];

export async function evaluate(context: BotContext): Promise<Signal[]> {
  const signals: Signal[] = [];
  for (const position of context.positions) {
    const rsi = context.marketData.indicators[position.symbol]?.rsi ?? 50;
    const daysHeld = (Date.now() - position.openedAt) / 86_400_000;
    if (universe.includes(position.symbol) && (rsi > 70 || daysHeld > 30)) {
      signals.push({ action: "sell", symbol: position.symbol, qty: position.qty, reason: `RSI normalized to ${rsi.toFixed(1)} or max hold reached.` });
    }
  }
  const candidates = universe.filter((symbol) => (context.marketData.indicators[symbol]?.rsi ?? 50) < 30 && !context.positions.some((position) => position.symbol === symbol));
  for (const symbol of candidates.slice(0, 2)) {
    signals.push({ action: "buy", symbol, notional: context.equity * 0.18, reason: `${symbol} RSI is oversold below 30.` });
  }
  return signals;
}

export function describe() {
  return "Buys oversold mega-cap tech names when RSI(14) is below 30, exits above 70 or after 30 days.";
}

export function schedule() {
  return "daily" as const;
}

export function runTime() {
  return "15:40";
}
