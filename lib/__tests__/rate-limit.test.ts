import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { checkRateLimit, clientAddress, resetRateLimits } from "../server/rate-limit";

describe("checkRateLimit", () => {
  beforeEach(() => resetRateLimits());

  it("allows requests up to the limit, then blocks until the window ends", () => {
    assert.equal(checkRateLimit("a", 2, 1000, 0).allowed, true);
    assert.equal(checkRateLimit("a", 2, 1000, 100).remaining, 0);

    const blocked = checkRateLimit("a", 2, 1000, 200);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.retryAfterSeconds, 1);

    assert.equal(checkRateLimit("a", 2, 1000, 1000).allowed, true);
  });

  it("counts each caller separately", () => {
    assert.equal(checkRateLimit("a", 1, 1000, 0).allowed, true);
    assert.equal(checkRateLimit("b", 1, 1000, 0).allowed, true);
    assert.equal(checkRateLimit("a", 1, 1000, 1).allowed, false);
  });
});

describe("clientAddress", () => {
  it("uses the first forwarded address", () => {
    const request = new Request("http://localhost/", { headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" } });
    assert.equal(clientAddress(request), "203.0.113.7");
  });

  it("falls back to a shared bucket when the host sends no address", () => {
    assert.equal(clientAddress(new Request("http://localhost/")), "unknown");
  });
});
