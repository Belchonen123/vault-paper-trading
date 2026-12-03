import "server-only";

import type { NormalizedBar } from "@/lib/alpaca/types";
import { bollingerBreakoutStrategy } from "@/lib/backtest/strategies/bollinger";
import { buyAndHoldStrategy } from "@/lib/backtest/strategies/buy-and-hold";
import { dcaStrategy } from "@/lib/backtest/strategies/dca";
import { maCrossoverStrategy } from "@/lib/backtest/strategies/ma-crossover";
import { rsiReversionStrategy } from "@/lib/backtest/strategies/rsi-reversion";
import type {
  BacktestConfig,
  BacktestResult,
  BacktestState,
  BacktestTrade,
  EquityPoint,
  StrategySignal,
  StrategyType,
} from "@/lib/backtest/types";

const slippage = 0.001;

const strategies: Record<StrategyType, (params: NonNullable<BacktestConfig["params"]>, state: BacktestState) => StrategySignal> = {
  "buy-and-hold": buyAndHoldStrategy,
  dca: dcaStrategy,
  "ma-crossover": maCrossoverStrategy,
  "rsi-reversion": rsiReversionStrategy,
  "bollinger-breakout": bollingerBreakoutStrategy,
};

export function runBacktest(config: BacktestConfig, bars: NormalizedBar[]): BacktestResult {
  const sortedBars = bars
    .filter((bar) => Number.isFinite(bar.close) && bar.close > 0)
    .sort((left, right) => left.time - right.time);

  if (sortedBars.length < 2) {
    throw new Error("At least two historical bars are required to run a backtest.");
  }

  const strategy = strategies[config.strategy];
  const state: BacktestState = {
    index: 0,
    bars: sortedBars,
    cash: config.initial_capital,
    positionQty: 0,
    positionCost: 0,
  };
  const trades: BacktestTrade[] = [];
  const equityCurve: EquityPoint[] = [];

  sortedBars.forEach((bar, index) => {
    state.index = index;
    const signal = strategy(config.params ?? {}, state);
    const trade = executeSignal(signal, bar, state, trades.length, config.symbol);
    if (trade) trades.push(trade);
    equityCurve.push({
      time: bar.time,
      value: state.cash + state.positionQty * bar.close,
      drawdown: 0,
    });
  });

  const equityWithDrawdown = attachDrawdowns(equityCurve);
  const finalEquity = equityWithDrawdown.at(-1)?.value ?? config.initial_capital;
  const drawdown = maxDrawdown(equityWithDrawdown);
  const buyHold = buyAndHold(config, sortedBars);

  return {
    config,
    final_equity: finalEquity,
    total_return_dollars: finalEquity - config.initial_capital,
    total_return: finalEquity / config.initial_capital - 1,
    sharpe: sharpeRatio(equityWithDrawdown),
    max_drawdown: drawdown.value,
    max_drawdown_start: drawdown.start,
    max_drawdown_end: drawdown.end,
    win_rate: winRate(trades),
    trades,
    equity_curve: equityWithDrawdown,
    buy_hold: buyHold,
  };
}

function executeSignal(
  signal: StrategySignal,
  bar: NormalizedBar,
  state: BacktestState,
  tradeIndex: number,
  symbol: string,
): BacktestTrade | null {
  if (signal.action === "hold") return null;

  if (signal.action === "buy") {
    const executionPrice = bar.close * (1 + slippage);
    const notional = Math.min(signal.notional ?? (signal.qty ?? 0) * executionPrice, state.cash);
    const quantity = notional / executionPrice;
    if (notional <= 0 || quantity <= 0) return null;
    state.cash -= notional;
    state.positionCost += notional;
    state.positionQty += quantity;
    return trade("buy", symbol, tradeIndex, bar, executionPrice, quantity, notional, undefined, signal.reason);
  }

  const executionPrice = bar.close * (1 - slippage);
  const quantity = Math.min(signal.qty ?? state.positionQty, state.positionQty);
  if (quantity <= 0) return null;
  const averageCost = state.positionQty > 0 ? state.positionCost / state.positionQty : 0;
  const notional = quantity * executionPrice;
  const pnl = (executionPrice - averageCost) * quantity;
  state.cash += notional;
  state.positionQty -= quantity;
  state.positionCost = Math.max(0, state.positionCost - averageCost * quantity);

  return trade("sell", symbol, tradeIndex, bar, executionPrice, quantity, notional, pnl, signal.reason);
}

function trade(
  action: "buy" | "sell",
  symbol: string,
  index: number,
  bar: NormalizedBar,
  executionPrice: number,
  quantity: number,
  notional: number,
  pnl?: number,
  reason = "Strategy signal.",
): BacktestTrade {
  return {
    id: `${symbol}-${bar.time}-${action}-${index}`,
    date: new Date(bar.time * 1000).toISOString().slice(0, 10),
    action,
    price: bar.close,
    executionPrice,
    quantity,
    notional,
    pnl,
    reason,
  };
}

function buyAndHold(config: BacktestConfig, bars: NormalizedBar[]) {
  const first = bars[0];
  const quantity = config.initial_capital / (first.close * (1 + slippage));
  const curve = attachDrawdowns(
    bars.map((bar) => ({
      time: bar.time,
      value: quantity * bar.close,
      drawdown: 0,
    })),
  );
  const finalEquity = curve.at(-1)?.value ?? config.initial_capital;

  return {
    final_equity: finalEquity,
    total_return: finalEquity / config.initial_capital - 1,
    total_return_dollars: finalEquity - config.initial_capital,
    equity_curve: curve,
  };
}

function attachDrawdowns(points: EquityPoint[]) {
  let peak = 0;
  return points.map((point) => {
    peak = Math.max(peak, point.value);
    const drawdown = peak > 0 ? point.value / peak - 1 : 0;
    return { ...point, drawdown };
  });
}

function maxDrawdown(points: EquityPoint[]) {
  let peak = points[0];
  let peakForMax = points[0];
  let troughForMax = points[0];
  let value = 0;

  for (const point of points) {
    if (point.value > peak.value) peak = point;
    const drawdown = peak.value > 0 ? point.value / peak.value - 1 : 0;
    if (drawdown < value) {
      value = drawdown;
      peakForMax = peak;
      troughForMax = point;
    }
  }

  return {
    value,
    start: peakForMax ? new Date(peakForMax.time * 1000).toISOString().slice(0, 10) : null,
    end: troughForMax ? new Date(troughForMax.time * 1000).toISOString().slice(0, 10) : null,
  };
}

function sharpeRatio(points: EquityPoint[]) {
  if (points.length < 3) return null;
  const returns = points.slice(1).map((point, index) => point.value / points[index].value - 1);
  const average = returns.reduce((sum, item) => sum + item, 0) / returns.length;
  const variance = returns.reduce((sum, item) => sum + (item - average) ** 2, 0) / Math.max(1, returns.length - 1);
  const std = Math.sqrt(variance);
  if (std === 0) return null;
  return (average / std) * Math.sqrt(252);
}

function winRate(trades: BacktestTrade[]) {
  const exits = trades.filter((trade) => trade.action === "sell" && typeof trade.pnl === "number");
  if (exits.length === 0) return null;
  return exits.filter((trade) => (trade.pnl ?? 0) > 0).length / exits.length;
}
