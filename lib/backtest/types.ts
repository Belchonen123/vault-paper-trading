import type { NormalizedBar } from "@/lib/alpaca/types";

export type StrategyType =
  | "buy-and-hold"
  | "dca"
  | "ma-crossover"
  | "rsi-reversion"
  | "bollinger-breakout";

export type DcaFrequency = "daily" | "weekly" | "monthly";

export type BacktestParams = {
  dcaAmount?: number;
  dcaFrequency?: DcaFrequency;
  shortPeriod?: number;
  longPeriod?: number;
  rsiPeriod?: number;
  oversold?: number;
  overbought?: number;
  bollingerPeriod?: number;
  stdDev?: number;
};

export type BacktestConfig = {
  strategy: StrategyType;
  symbol: string;
  start_date: string;
  end_date: string;
  initial_capital: number;
  params?: BacktestParams;
};

export type BacktestState = {
  index: number;
  bars: NormalizedBar[];
  cash: number;
  positionQty: number;
  positionCost: number;
  lastTradeDate?: string;
};

export type StrategySignal = {
  action: "buy" | "sell" | "hold";
  qty?: number;
  notional?: number;
  reason?: string;
};

export type BacktestTrade = {
  id: string;
  date: string;
  action: "buy" | "sell";
  price: number;
  executionPrice: number;
  quantity: number;
  notional: number;
  pnl?: number;
  reason: string;
};

export type EquityPoint = {
  time: number;
  value: number;
  drawdown: number;
};

export type BacktestResult = {
  config: BacktestConfig;
  final_equity: number;
  total_return: number;
  total_return_dollars: number;
  sharpe: number | null;
  max_drawdown: number;
  max_drawdown_start: string | null;
  max_drawdown_end: string | null;
  win_rate: number | null;
  trades: BacktestTrade[];
  equity_curve: EquityPoint[];
  buy_hold: {
    final_equity: number;
    total_return: number;
    total_return_dollars: number;
    equity_curve: EquityPoint[];
  };
};
