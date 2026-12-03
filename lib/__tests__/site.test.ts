import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getSiteUrl } from "../site";

describe("getSiteUrl", () => {
  it("uses the configured address and trims a trailing slash", () => {
    assert.equal(getSiteUrl({ NEXT_PUBLIC_APP_URL: "https://vault.example/" }), "https://vault.example");
  });

  it("ignores a localhost address left in production settings", () => {
    assert.equal(
      getSiteUrl({
        NODE_ENV: "production",
        NEXT_PUBLIC_APP_URL: "http://localhost:3000",
        VERCEL_PROJECT_PRODUCTION_URL: "vault-training.vercel.app",
      }),
      "https://vault-training.vercel.app",
    );
  });

  it("keeps localhost while developing", () => {
    assert.equal(getSiteUrl({ NODE_ENV: "development", NEXT_PUBLIC_APP_URL: "http://localhost:3000" }), "http://localhost:3000");
    assert.equal(getSiteUrl({}), "http://localhost:3000");
  });
});
