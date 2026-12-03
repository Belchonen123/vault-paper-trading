import type { BotContext, Signal } from "@/lib/bots/types";

export async function evaluate(context: BotContext): Promise<Signal[]> {
  const indicator = context.marketData.indicators.QQQ ?? {};
  const owns = context.positions.find((position) => position.symbol === "QQQ");
  if ((indicator.sma50 ?? 0) > (indicator.sma200 ?? Number.POSITIVE_INFINITY) && !owns) {
    return [{ action: "buy", symbol: "QQQ", notional: context.cash * 0.98, reason: "50-day SMA is above the 200-day SMA." }];
  }
  if ((indicator.sma50 ?? 0) < (indicator.sma200 ?? 0) && owns) {
    return [{ action: "sell", symbol: "QQQ", qty: owns.qty, reason: "50-day SMA crossed below the 200-day SMA." }];
  }
  return [];
}

export function describe() {
  return "Trades QQQ when the 50-day moving average crosses the 200-day moving average.";
}

export function schedule() {
  return "daily" as const;
}

export function runTime() {
  return "15:45";
}
