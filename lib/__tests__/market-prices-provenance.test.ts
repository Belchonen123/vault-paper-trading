import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { GET } from "../../app/api/market/prices/route";

const keys = ["APCA_API_KEY_ID", "APCA_API_SECRET_KEY"] as const;
const saved = keys.map((name) => process.env[name]);
afterEach(() => {
  mock.restoreAll();
  keys.forEach((name, index) => {
    const value = saved[index];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  });
});

async function read(symbols: string) {
  const request = new Request("http://localhost/api/market/prices?symbols=" + encodeURIComponent(symbols));
  const response = await GET(request);
  assert.equal(response.status, 200);
  return (await response.json()).prices;
}

test("missing provider settings visibly mark generated equities and crypto", async () => {
  keys.forEach((name) => delete process.env[name]);
  const fetch = mock.method(globalThis, "fetch", async () => { throw Error("Unexpected network read"); });
  const prices = await read("AAPL,BTC/USD");
  assert.deepEqual(prices.map((row: {label: string}) => row.label), ["Simulated", "Simulated"]);
  assert.equal(fetch.mock.callCount(), 0);
});

test("only symbols with a returned stock bar get the market label", async () => {
  keys.forEach((name) => { process.env[name] = "fixture"; });
  mock.method(globalThis, "fetch", async (url: string) => Response.json(
    url.includes("/clock") ? {is_open: false} : {bars: {AAPL: {c: 12, o: 11}}},
  ));
  const [stock, missing] = await read("AAPL,MSFT");
  assert.equal(stock.price, 12);
  assert.equal(stock.label, "Last close");
  assert.deepEqual(stock.sparkline, []);
  assert.equal(missing.label, "Simulated");
});

test("a provider midpoint outranks a simulated trade and excludes simulated history", async () => {
  keys.forEach((name) => { process.env[name] = "fixture"; });
  mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("/clock")) return Response.json({is_open: true});
    if (url.includes("/latest/quotes")) return Response.json({quotes: {"BTC/USD": {bp: 80, ap: 84}}});
    return new Response(null, {status: 503});
  });
  const [crypto] = await read("BTC/USD");
  assert.equal(crypto.price, 82);
  assert.equal(crypto.label, "24/7");
  assert.deepEqual(crypto.sparkline, []);
  assert.equal(crypto.dayChangePercent, null);
});
