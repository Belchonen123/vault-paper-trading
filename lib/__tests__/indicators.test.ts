import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { bollingerBands, ema, rsi, sma } from "../indicators";

describe("sma", () => {
  it("is empty until the window fills, then averages the window", () => {
    assert.deepEqual(sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
  });
});

describe("ema", () => {
  it("seeds with the simple average and then weights recent prices", () => {
    const result = ema([10, 10, 10, 13], 3);
    assert.deepEqual(result.slice(0, 3), [null, null, 10]);
    // multiplier 0.5: (13 - 10) * 0.5 + 10
    assert.equal(result[3], 11.5);
  });
});

describe("rsi", () => {
  it("is 100 when prices only rise", () => {
    const result = rsi([1, 2, 3, 4, 5, 6], 3);
    assert.equal(result[2], null);
    assert.equal(result[3], 100);
    assert.equal(result[5], 100);
  });

  it("is 0 when prices only fall", () => {
    assert.equal(rsi([6, 5, 4, 3, 2, 1], 3)[5], 0);
  });

  it("returns only nulls when there is not enough history", () => {
    assert.deepEqual(rsi([1, 2, 3], 3), [null, null, null]);
  });
});

describe("bollingerBands", () => {
  it("collapses to the average when prices do not move", () => {
    const last = bollingerBands([5, 5, 5, 5], 3, 2)[3];
    assert.deepEqual(last, { upper: 5, middle: 5, lower: 5 });
  });

  it("puts the bands the same distance above and below the average", () => {
    const last = bollingerBands([1, 2, 3], 3, 2)[2];
    assert.equal(last.middle, 2);
    assert.ok(last.upper !== null && last.lower !== null);
    assert.ok(Math.abs(last.upper! - 2 - (2 - last.lower!)) < 1e-12);
    assert.ok(last.upper! > 2);
  });
});
