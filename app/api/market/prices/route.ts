import { NextResponse } from "next/server";

import { getCryptoBars, getCryptoLatestQuote, getCryptoLatestTrade } from "@/lib/alpaca/crypto";
import { fromRouteSymbol, isCryptoSymbol } from "@/lib/assets";
import { logServerError } from "@/lib/logger";
import { getMarketStatus } from "@/lib/market-status";

export const dynamic = "force-dynamic";

type PricePayload = {
  symbol: string;
  price: number;
  dayChangePercent: number | null;
  sparkline: number[];
  updatedAt: string;
  label: "Live" | "Last close" | "24/7" | "Simulated";
  assetClass: "stocks" | "crypto";
};

type AlpacaBar = {
  c?: number;
  o?: number;
};

const MARKET_DATA_URL = "https://data.alpaca.markets/v2/stocks";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const simulate = searchParams.get("simulate");
  const symbols = (searchParams.get("symbols") ?? "")
    .split(",")
    .map((symbol) => fromRouteSymbol(symbol))
    .filter(Boolean)
    .slice(0, 50);

  if (symbols.length === 0) {
    return NextResponse.json({ prices: [] });
  }

  if (simulate === "rate-limit") {
    return NextResponse.json(
      { message: "Slowing down to respect API limits." },
      { status: 429 },
    );
  }

  const market = await getMarketStatus();
  const stockSymbols = symbols.filter((symbol) => !isCryptoSymbol(symbol));
  const cryptoSymbols = symbols.filter(isCryptoSymbol);
  const [stockPrices, cryptoPrices] = await Promise.all([
    getMarketPrices(stockSymbols, simulate === "market-closed" ? false : market.isOpen),
    getCryptoPrices(cryptoSymbols),
  ]);

  return NextResponse.json({ prices: [...stockPrices, ...cryptoPrices] });
}

async function getMarketPrices(symbols: string[], isMarketOpen: boolean): Promise<PricePayload[]> {
  if (symbols.length === 0) {
    return [];
  }

  const key = process.env.APCA_API_KEY_ID;
  const secret = process.env.APCA_API_SECRET_KEY;

  if (!key || !secret) {
    return symbols.map((symbol) => createMockPrice(symbol));
  }

  try {
    const response = await fetch(
      `${MARKET_DATA_URL}/bars/latest?symbols=${symbols.join(",")}&feed=iex`,
      {
        headers: {
          "APCA-API-KEY-ID": key,
          "APCA-API-SECRET-KEY": secret,
        },
        cache: "no-store",
      },
    );

    if (!response.ok) {
      if (response.status === 429) {
        throw new Error("429");
      }

      return symbols.map((symbol) => createMockPrice(symbol));
    }

    const data = (await response.json()) as { bars?: Record<string, AlpacaBar> };

    return symbols.map((symbol) => {
      const bar = data.bars?.[symbol];

      if (!bar?.c) {
        return createMockPrice(symbol);
      }

      const open = bar.o || bar.c;
      const dayChangePercent = open > 0 ? (bar.c - open) / open : 0;

      return {
        symbol,
        price: bar.c,
        dayChangePercent,
        sparkline: [],
        updatedAt: new Date().toISOString(),
        label: isMarketOpen ? "Live" : "Last close",
        assetClass: "stocks",
      };
    });
  } catch (error) {
    logServerError(error, { route: "/api/market/prices", action: "getMarketPrices" });
    return symbols.map((symbol) => createMockPrice(symbol));
  }
}

async function getCryptoPrices(symbols: string[]): Promise<PricePayload[]> {
  return Promise.all(
    symbols.map(async (symbol) => {
      const [quote, trade] = await Promise.all([
        getCryptoLatestQuote(symbol),
        getCryptoLatestTrade(symbol),
      ]);
      const mid = quote.bidPrice && quote.askPrice ? (quote.bidPrice + quote.askPrice) / 2 : 0;
      const realTrade = !trade.simulated && trade.price > 0;
      const realMid = !quote.simulated && mid > 0;
      const simulated = !realTrade && !realMid;
      const price = realTrade ? trade.price : realMid ? mid : trade.price || mid;
      const bars = await getCryptoBars(symbol, "15Min", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), new Date().toISOString());
      const usableBars = bars.filter((bar) => Boolean(bar.simulated) === simulated);
      const open = usableBars[0]?.open;
      const dayChangePercent = open && open > 0 ? (price - open) / open : null;

      return {
        symbol,
        price,
        dayChangePercent,
        sparkline: usableBars.slice(-18).map((bar) => bar.close),
        updatedAt: realMid && !realTrade ? quote.timestamp : trade.timestamp,
        label: simulated ? "Simulated" : "24/7",
        assetClass: "crypto",
      };
    }),
  );
}

function createMockPrice(symbol: string): PricePayload {
  const seed = Array.from(symbol).reduce((total, letter) => total + letter.charCodeAt(0), 0);
  const price = Number((70 + (seed % 220) + Math.sin(seed) * 8).toFixed(2));
  const dayChangePercent = Number((((seed % 13) - 6) / 100).toFixed(4));

  return {
    symbol,
    price,
    dayChangePercent,
    sparkline: createSparkline(symbol, price, dayChangePercent),
    updatedAt: new Date().toISOString(),
    label: "Simulated",
    assetClass: isCryptoSymbol(symbol) ? "crypto" : "stocks",
  };
}

function createSparkline(symbol: string, price: number, dayChangePercent: number) {
  const seed = Array.from(symbol).reduce((total, letter) => total + letter.charCodeAt(0), 0);

  return Array.from({ length: 18 }, (_, index) => {
    const progress = index / 17;
    const trend = price * dayChangePercent * progress;
    const wave = Math.sin(index * 0.85 + seed) * price * 0.003;

    return Number((price - price * dayChangePercent + trend + wave).toFixed(2));
  });
}
