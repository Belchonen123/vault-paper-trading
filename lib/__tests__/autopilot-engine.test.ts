import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { NormalizedBar } from "../alpaca/types";
import {
  DEFAULT_METHODS,
  type AutopilotMethod,
  leaderboard,
  newSleeve,
  stepMethod,
} from "../autopilot/engine";

const DAY = 86_400;
const START = Date.UTC(2025, 0, 6) / 1000; // a Monday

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

function method(overrides: Partial<AutopilotMethod>): AutopilotMethod {
  return { methodId: "m", label: "M", strategy: "buy-and-hold", symbol: "SPY", params: {}, budget: 1000, ...overrides };
}

describe("stepMethod", () => {
  it("buy and hold invests its whole budget on the first run, then holds", () => {
    const first = stepMethod(method({}), newSleeve(1000), bars([100, 100, 100]));
    assert.equal(first.order?.side, "buy");
    assert.equal(first.order?.notional, 1000);
    assert.equal(first.sleeve.cash, 0);
    assert.equal(first.sleeve.qty, 10);

    const later = stepMethod(method({}), first.sleeve, bars([100, 100, 100, 101]));
    assert.equal(later.order, null);
  });

  it("does not trade twice on the same day", () => {
    const first = stepMethod(method({}), newSleeve(1000), bars([100]));
    const again = stepMethod(method({ strategy: "dca", params: { dcaAmount: 50, dcaFrequency: "daily" } }), first.sleeve, bars([100]));
    assert.equal(again.order, null);
    assert.equal(again.note, "Already traded today.");
  });

  it("caps every order at the guardrail and never spends more than the budget", () => {
    const capped = stepMethod(method({ budget: 10_000 }), newSleeve(10_000), bars([50]), {
      maxOrderNotional: 2_500,
      minOrderNotional: 1,
    });
    assert.equal(capped.order?.notional, 2_500);
    assert.equal(capped.sleeve.cash, 7_500);

    const broke = stepMethod(method({ strategy: "dca", params: { dcaAmount: 100, dcaFrequency: "daily" } }), newSleeve(0), bars([50]));
    assert.equal(broke.order, null);
  });

  it("sells only shares the method itself bought", () => {
    // RSI falls to 0 (oversold: buy), then rises to 100 (overbought: sell).
    const falling = bars([110, 108, 106, 104, 102, 100]);
    const rsiMethod = method({ strategy: "rsi-reversion", params: { rsiPeriod: 3, oversold: 30, overbought: 70 } });
    const bought = stepMethod(rsiMethod, newSleeve(1000), falling);
    assert.equal(bought.order?.side, "buy");

    const rising = bars([110, 108, 106, 104, 102, 100, 103, 106, 109, 112]);
    const sold = stepMethod(rsiMethod, bought.sleeve, rising);
    assert.equal(sold.order?.side, "sell");
    assert.ok(Math.abs((sold.order?.qty ?? 0) - bought.sleeve.qty) < 1e-9);
    assert.equal(sold.sleeve.qty, 0);
    assert.ok(sold.sleeve.cash > 1000, "sold for more than it paid");
  });

  it("waits when there is not enough history for a slow average", () => {
    const slow = DEFAULT_METHODS.find((item) => item.methodId === "ma-50-200-spy")!;
    const result = stepMethod(slow, newSleeve(1000), bars(Array.from({ length: 60 }, (_, index) => 100 + index)));
    assert.equal(result.order, null);
    assert.equal(result.note, "No signal today.");
  });

  it("ignores bad bars and reports missing data", () => {
    assert.equal(stepMethod(method({}), newSleeve(1000), []).note, "No market data.");
    assert.equal(stepMethod(method({}), newSleeve(1000), bars([0, -1])).note, "No market data.");
  });
});

describe("leaderboard", () => {
  it("ranks methods by return and compares each with holding the symbol", () => {
    const rows = leaderboard([
      { method: method({ methodId: "cash", label: "Stayed in cash" }), sleeve: newSleeve(1000), lastPrice: 120, startPrice: 100 },
      {
        method: method({ methodId: "held", label: "Held" }),
        sleeve: { cash: 0, qty: 10, cost: 1000, tradeCount: 1 },
        lastPrice: 120,
        startPrice: 100,
      },
    ]);

    assert.deepEqual(rows.map((row) => row.methodId), ["held", "cash"]);
    assert.ok(Math.abs(rows[0].totalReturn - 0.2) < 1e-9);
    assert.ok(Math.abs(rows[0].vsHold ?? 1) < 1e-9);
    assert.ok(Math.abs((rows[1].vsHold ?? 0) - -0.2) < 1e-9);
  });

  it("every default method has a unique id and a budget", () => {
    const ids = new Set(DEFAULT_METHODS.map((item) => item.methodId));
    assert.equal(ids.size, DEFAULT_METHODS.length);
    assert.ok(DEFAULT_METHODS.every((item) => item.budget > 0));
  });
});
