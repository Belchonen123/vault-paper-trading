import type { BotDefinition } from "@/lib/bots/types";

export const INITIAL_BOT_CAPITAL = 10_000;

export const botDefinitions: BotDefinition[] = [
  {
    slug: "buy-and-hold",
    name: "Buy and Hold",
    description: "Benchmark bot that buys SPY with all available capital on day one and holds forever.",
    strategyType: "buy-and-hold",
    strategyConfig: { symbol: "SPY" },
    schedule: "daily",
    runTime: "09:35",
  },
  {
    slug: "dca-weekly",
    name: "DCA Weekly",
    description: "Invests $200 into VOO every Monday at the open and lets compounding do the work.",
    strategyType: "dca-weekly",
    strategyConfig: { symbol: "VOO", amount: 200, weekday: 1 },
    schedule: "weekly",
    runTime: "09:35",
  },
  {
    slug: "ma-crossover",
    name: "MA Crossover",
    description: "Trades QQQ using a classic 50-day versus 200-day moving average crossover.",
    strategyType: "ma-crossover",
    strategyConfig: { symbol: "QQQ", shortPeriod: 50, longPeriod: 200 },
    schedule: "daily",
    runTime: "15:45",
  },
  {
    slug: "rsi-reversion",
    name: "RSI Reversion",
    description: "Looks for oversold mega-cap tech names and exits when momentum normalizes.",
    strategyType: "rsi-reversion",
    strategyConfig: { universe: ["AAPL", "MSFT", "GOOGL", "AMZN", "META"], period: 14, buyBelow: 30, sellAbove: 70, maxHoldDays: 30 },
    schedule: "daily",
    runTime: "15:40",
  },
  {
    slug: "bollinger-breakout",
    name: "Bollinger Breakout",
    description: "Chases breakouts in high-beta semis and exits failed moves quickly.",
    strategyType: "bollinger-breakout",
    strategyConfig: { universe: ["NVDA", "TSLA", "AMD", "AVGO"], period: 20, stdDev: 2, maxHoldDays: 14 },
    schedule: "daily",
    runTime: "15:35",
  },
  {
    slug: "dip-buyer",
    name: "Dip Buyer",
    description: "Buys SPY after sharp red days and takes profits or exits after two weeks.",
    strategyType: "dip-buyer",
    strategyConfig: { symbol: "SPY", dipPercent: -2, profitTarget: 5, maxHoldDays: 14, capitalFraction: 0.25 },
    schedule: "daily",
    runTime: "15:50",
  },
  {
    slug: "dual-momentum",
    name: "Dual Momentum",
    description: "Monthly rotation into the strongest positive six-month performer across SPY, QQQ, GLD, and TLT.",
    strategyType: "dual-momentum",
    strategyConfig: { universe: ["SPY", "QQQ", "GLD", "TLT"], lookbackMonths: 6, holdings: 1 },
    schedule: "monthly",
    runTime: "10:00",
  },
  {
    slug: "sector-rotation",
    name: "Sector Rotation",
    description: "Holds the three strongest S&P sector ETFs by trailing three-month performance.",
    strategyType: "sector-rotation",
    strategyConfig: { universe: ["XLK", "XLF", "XLE", "XLV", "XLY", "XLI", "XLP", "XLU", "XLB", "XLRE", "XLC"], lookbackMonths: 3, holdings: 3 },
    schedule: "monthly",
    runTime: "10:05",
  },
  {
    slug: "volatility-hedge",
    name: "Volatility Hedge",
    description: "Switches between SPY and TLT based on whether VIX is above or below 25.",
    strategyType: "volatility-hedge",
    strategyConfig: { riskOn: "SPY", hedge: "TLT", vixThreshold: 25 },
    schedule: "daily",
    runTime: "10:15",
  },
  {
    slug: "claude-discretionary",
    name: "Claude Discretionary",
    description: "Reads news for a fixed watchlist and asks Claude for a constrained daily rebalance.",
    strategyType: "claude-discretionary",
    strategyConfig: {
      universe: ["AAPL", "MSFT", "NVDA", "GOOGL", "META", "AMZN", "TSLA", "NFLX", "JPM", "V", "UNH", "JNJ", "XOM", "CAT", "BA", "DIS", "NKE", "MCD", "KO", "WMT"],
      maxWeight: 0.25,
      maxPositions: 6,
    },
    schedule: "daily",
    runTime: "09:00",
  },
];

export function getBotDefinition(slug: string) {
  return botDefinitions.find((bot) => bot.slug === slug);
}
