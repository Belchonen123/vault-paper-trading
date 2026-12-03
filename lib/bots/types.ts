export type BotStatus = "running" | "paused" | "stopped";
export type BotSchedule = "daily" | "weekly" | "monthly" | "on-event";

export type BotDefinition = {
  slug: string;
  name: string;
  description: string;
  strategyType: string;
  strategyConfig: Record<string, unknown>;
  schedule: BotSchedule;
  runTime: string;
};

export type Bot = BotDefinition & {
  startingCapital: number;
  currentEquity: number;
  currentCash: number;
  status: BotStatus;
  startedAt: number;
  lastEvaluatedAt?: number;
};

export type BotPosition = {
  symbol: string;
  qty: number;
  avgEntryPrice: number;
  openedAt: number;
};

export type BotEquitySnapshot = {
  date: string;
  equity: number;
  cash: number;
  positionsValue: number;
  dailyReturn: number;
  cumulativeReturn: number;
};

export type MarketDataSnapshot = {
  date: string;
  prices: Record<string, number>;
  changes: Record<string, number>;
  indicators: Record<string, { rsi?: number; sma50?: number; sma200?: number; bollingerUpper?: number; bollingerLower?: number; sixMonthReturn?: number; threeMonthReturn?: number }>;
  news: Record<string, string[]>;
};

export type BotContext = {
  bot: Bot;
  positions: BotPosition[];
  cash: number;
  equity: number;
  marketData: MarketDataSnapshot;
  history: BotEquitySnapshot[];
};

export type Signal = {
  action: "buy" | "sell" | "rebalance";
  symbol?: string;
  qty?: number;
  notional?: number;
  targetWeights?: Record<string, number>;
  reason: string;
};

export type BotStats = {
  totalReturn: number;
  ytdReturn: number;
  monthReturn: number;
  weekReturn: number;
  sharpeRatio: number;
  sortino: number;
  maxDrawdown: number;
  currentDrawdown: number;
  winRate: number;
  totalTrades: number;
  avgHoldDays: number;
  tStatistic?: number;
  pValue?: number;
  significanceLabel: string;
};
