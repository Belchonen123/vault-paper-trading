import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { validateOrderRequest } from "../orders/validate";

function message(result: ReturnType<typeof validateOrderRequest>) {
  return result.ok ? null : result.message;
}

describe("validateOrderRequest", () => {
  it("accepts a market order by share quantity", () => {
    const result = validateOrderRequest({ symbol: "aapl", side: "buy", orderType: "market", qty: "2" });
    assert.deepEqual(result, {
      ok: true,
      order: {
        symbol: "AAPL",
        side: "buy",
        orderType: "market",
        timeInForce: "day",
        qty: "2",
        notional: undefined,
        limitPrice: undefined,
      },
    });
  });

  it("accepts a dollar-amount market order and a crypto pair", () => {
    const result = validateOrderRequest({ symbol: "BTC/USD", notional: "25.50", timeInForce: "gtc" });
    assert.ok(result.ok);
    assert.equal(result.order.notional, "25.50");
    assert.equal(result.order.timeInForce, "gtc");
  });

  it("requires a limit price on limit orders", () => {
    assert.equal(
      message(validateOrderRequest({ symbol: "AAPL", orderType: "limit", qty: "1" })),
      "A limit order needs a positive limit price.",
    );
    assert.ok(validateOrderRequest({ symbol: "AAPL", orderType: "limit", qty: "1", limit_price: "190.25" }).ok);
  });

  it("rejects zero, negative, non-numeric and absurd sizes", () => {
    for (const qty of ["0", "-1", "abc", "1; DROP", "99999999999", {}, true]) {
      assert.equal(message(validateOrderRequest({ symbol: "AAPL", qty })), "Quantity must be a positive number.", String(qty));
    }
    assert.equal(
      message(validateOrderRequest({ symbol: "AAPL", notional: "-5" })),
      "Dollar amount must be a positive number.",
    );
  });

  it("needs exactly one of quantity and dollar amount", () => {
    assert.equal(message(validateOrderRequest({ symbol: "AAPL" })), "Enter a quantity or a dollar amount.");
    assert.equal(
      message(validateOrderRequest({ symbol: "AAPL", qty: "1", notional: "10" })),
      "Send a quantity or a dollar amount, not both.",
    );
  });

  it("rejects unknown sides, order types and symbols", () => {
    assert.equal(message(validateOrderRequest({ symbol: "AAPL", qty: "1", side: "short" })), "Side must be buy or sell.");
    assert.equal(
      message(validateOrderRequest({ symbol: "AAPL", qty: "1", orderType: "stop" })),
      "Order type must be market or limit.",
    );
    for (const symbol of ["", "../etc", "AAPL?x=1", "TOOLONGSYMBOL", 42]) {
      assert.equal(message(validateOrderRequest({ symbol, qty: "1" })), "Enter a valid stock or crypto symbol.", String(symbol));
    }
  });

  it("validates option contracts and defaults them to one contract", () => {
    const result = validateOrderRequest({ optionSymbol: "aapl270115c00190000", orderType: "limit", limit_price: "4.20" });
    assert.ok(result.ok);
    assert.equal(result.order.optionSymbol, "AAPL270115C00190000");
    assert.equal(result.order.qty, "1");
    assert.equal(
      message(validateOrderRequest({ optionSymbol: "AAPL-CALL", qty: "1" })),
      "That option contract symbol is not valid.",
    );
  });
});
