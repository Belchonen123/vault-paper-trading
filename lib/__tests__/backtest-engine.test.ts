import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { NormalizedBar } from "../alpaca/types";
import { runBacktest } from "../backtest/engine";
import type { BacktestConfig } from "../backtest/types";

const DAY = 86_400;
const START = Date.UTC(2025, 0, 2) / 1000;

function bars(closes: number[]): NormalizedBar[] {
  return closes.map((close, index) => ({
    time: START + index * DAY,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1000,
  }));
}

function config(overrides: Partial<BacktestConfig> = {}): BacktestConfig {
  return {
    strategy: "buy-and-hold",
    symbol: "TEST",
    start_date: "2025-01-02",
    end_date: "2025-03-01",
    initial_capital: 10_000,
    ...overrides,
  };
}

describe("runBacktest", () => {
  it("refuses to run on fewer than two bars", () => {
    assert.throws(() => runBacktest(config(), bars([100])), /At least two historical bars/);
  });

  it("matches the buy-and-hold benchmark when the strategy is buy and hold", () => {
    const result = runBacktest(config(), bars([100, 110, 121]));

    assert.equal(result.trades.length, 1);
    assert.equal(result.trades[0].action, "buy");
    assert.ok(Math.abs(result.final_equity - result.buy_hold.final_equity) < 1e-6);
    // 21% price gain, less 0.1% slippage on the way in.
    assert.ok(Math.abs(result.total_return - (1.21 / 1.001 - 1)) < 1e-9);
    assert.equal(result.total_return_dollars, result.final_equity - 10_000);
  });

  it("reports the largest peak-to-trough fall as the maximum drawdown", () => {
    const result = runBacktest(config(), bars([100, 200, 100, 150]));

    assert.ok(Math.abs(result.max_drawdown - -0.5) < 1e-9);
    assert.equal(result.max_drawdown_start, "2025-01-03");
    assert.equal(result.max_drawdown_end, "2025-01-04");
  });

  it("ignores bars with a missing or non-positive close and sorts by time", () => {
    const shuffled = bars([100, 0, 120]).reverse();
    const result = runBacktest(config(), shuffled);

    assert.equal(result.equity_curve.length, 2);
    assert.ok(result.equity_curve[0].time < result.equity_curve[1].time);
  });

  it("never spends more cash than the account holds", () => {
    const result = runBacktest(
      config({ strategy: "dca", initial_capital: 250, params: { dcaAmount: 100, dcaFrequency: "daily" } }),
      bars([10, 10, 10, 10, 10, 10]),
    );
    const spent = result.trades.filter((trade) => trade.action === "buy").reduce((sum, trade) => sum + trade.notional, 0);

    assert.ok(spent <= 250 + 1e-9);
    assert.ok(result.equity_curve.every((point) => point.value >= 0));
  });
});
