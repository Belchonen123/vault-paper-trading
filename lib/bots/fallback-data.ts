import { botDefinitions, INITIAL_BOT_CAPITAL } from "@/lib/bots/definitions";
import { computeBotStats } from "@/lib/bots/stats";

export type BotLabRow = ReturnType<typeof getFallbackBotLabData>["rows"][number];

export function getFallbackBotLabData() {
  const startedAt = Date.now() - 72 * 86_400_000;
  const rows = botDefinitions.map((definition) => {
    const snapshots = Array.from({ length: 72 }, (_, index) => {
      const date = new Date(startedAt + index * 86_400_000).toISOString().slice(0, 10);
      return { date, dailyReturn: seededReturn(definition.slug, index) };
    }).reduce<Array<{ date: string; equity: number; cash: number; positionsValue: number; dailyReturn: number; cumulativeReturn: number }>>((points, item, index) => {
      const previous = points[index - 1]?.equity ?? INITIAL_BOT_CAPITAL;
      const equity = previous * (1 + item.dailyReturn);
      const cash = equity * (0.08 + (Math.abs(hash(`${definition.slug}-cash-${index}`)) % 16) / 100);
      points.push({
        date: item.date,
        equity,
        cash,
        positionsValue: equity - cash,
        dailyReturn: item.dailyReturn,
        cumulativeReturn: (equity - INITIAL_BOT_CAPITAL) / INITIAL_BOT_CAPITAL,
      });
      return points;
    }, []);
    const orders = Array.from({ length: 5 + Math.abs(hash(definition.slug)) % 16 }, (_, index) => ({
      symbol: symbolFor(definition.slug, index),
      side: index % 3 === 0 ? "sell" : "buy",
      qty: 1 + (index % 8),
      type: "market",
      status: "filled",
      filledPrice: 95 + (Math.abs(hash(`${definition.slug}-${index}`)) % 25_000) / 100,
      submittedAt: startedAt + index * 4 * 86_400_000,
      reason: `${definition.name} strategy signal.`,
    }));
    const stats = computeBotStats({
      equityCurve: snapshots.map((point) => point.equity),
      returns: snapshots.map((point) => point.dailyReturn).slice(1),
      trades: orders,
      startingCapital: INITIAL_BOT_CAPITAL,
    });
    return {
      bot: {
        ...definition,
        strategyConfig: definition.strategyConfig,
        startingCapital: INITIAL_BOT_CAPITAL,
        currentEquity: snapshots[snapshots.length - 1]?.equity ?? INITIAL_BOT_CAPITAL,
        currentCash: snapshots[snapshots.length - 1]?.cash ?? INITIAL_BOT_CAPITAL,
        status: "running" as const,
        startedAt,
      },
      stats,
      snapshots,
      orders,
      positions: [{ symbol: symbolFor(definition.slug, 0), qty: 8, avgEntryPrice: 180, openedAt: startedAt + 20 * 86_400_000 }],
      backtests: ["2020", "2022", "2023", "2024", "Last 12 months"].map((period) => ({
        period,
        totalReturn: (Math.abs(hash(`${definition.slug}-${period}`)) % 42 - 10) / 100,
        sharpeRatio: (Math.abs(hash(`${period}-${definition.slug}`)) % 24) / 10 - 0.3,
        maxDrawdown: -(8 + Math.abs(hash(`${period}-dd-${definition.slug}`)) % 22) / 100,
        winRate: 0.35 + (Math.abs(hash(`${period}-wr-${definition.slug}`)) % 42) / 100,
      })),
    };
  }).sort((left, right) => right.stats.totalReturn - left.stats.totalReturn);

  return {
    startedAt,
    rows,
    posts: [{
      date: new Date().toISOString().slice(0, 10),
      title: "Bot Lab daily - seeded preview",
      content: "## Today's Lab Notes\n\nThe seeded preview is live. Results are paper-trading research data, not investment advice. The first thing to notice is not just who leads, but which bots have enough days observed to make the ranking meaningful.",
      createdAt: Date.now(),
    }],
  };
}

function seededReturn(slug: string, day: number) {
  const drift: Record<string, number> = { "claude-discretionary": 0.00058, "sector-rotation": 0.00045, "bollinger-breakout": 0.00062, "buy-and-hold": 0.00034 };
  return (drift[slug] ?? 0.00025) + ((hash(`${slug}-${day}`) % 180) - 90) / 10000;
}

function symbolFor(slug: string, index: number) {
  const map: Record<string, string[]> = {
    "buy-and-hold": ["SPY"],
    "dca-weekly": ["VOO"],
    "ma-crossover": ["QQQ"],
    "rsi-reversion": ["AAPL", "MSFT", "GOOGL", "AMZN", "META"],
    "bollinger-breakout": ["NVDA", "TSLA", "AMD", "AVGO"],
    "dip-buyer": ["SPY"],
    "dual-momentum": ["SPY", "QQQ", "GLD", "TLT"],
    "sector-rotation": ["XLK", "XLF", "XLE", "XLV", "XLY"],
    "volatility-hedge": ["SPY", "TLT"],
    "claude-discretionary": ["NVDA", "MSFT", "JPM", "XOM", "V"],
  };
  const symbols = map[slug] ?? ["SPY"];
  return symbols[index % symbols.length] ?? "SPY";
}

function hash(value: string) {
  let result = 0;
  for (let index = 0; index < value.length; index++) result = (result * 31 + value.charCodeAt(index)) | 0;
  return result;
}
