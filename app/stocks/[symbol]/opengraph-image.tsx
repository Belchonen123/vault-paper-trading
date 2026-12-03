import { ImageResponse } from "@vercel/og";

import { fromRouteSymbol, isCryptoSymbol } from "@/lib/assets";

export const runtime = "edge";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

type StockOgProps = {
  params: {
    symbol: string;
  };
};

export default async function Image({ params }: StockOgProps) {
  const symbol = fromRouteSymbol(params.symbol);
  const price = await getPrice(symbol);
  const positive = price.change >= 0;
  const priceLabel = `$${price.value.toFixed(2)}`;
  const changeLabel = `${positive ? "+" : ""}${(price.change * 100).toFixed(2)}%`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#0A0A0A",
          color: "#FFFFFF",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 72,
          fontFamily: "Inter, Arial, sans-serif",
        }}
      >
        <div style={{ color: "#9CA3AF", fontSize: 28, letterSpacing: 8 }}>
          {isCryptoSymbol(symbol) ? "VAULT CRYPTO" : "VAULT STOCK"}
        </div>
        <div style={{ fontSize: 118, fontWeight: 800, marginTop: 28 }}>{symbol}</div>
        <div style={{ display: "flex", gap: 32, alignItems: "baseline", marginTop: 20 }}>
          <div style={{ fontSize: 58, fontWeight: 700 }}>{priceLabel}</div>
          <div style={{ color: positive ? "#00C805" : "#FF5000", fontSize: 40, fontWeight: 700 }}>
            {changeLabel}
          </div>
        </div>
      </div>
    ),
    size,
  );
}

async function getPrice(symbol: string) {
  try {
    const key = process.env.APCA_API_KEY_ID;
    const secret = process.env.APCA_API_SECRET_KEY;

    if (!key || !secret) {
      return fallbackPrice(symbol);
    }

    const response = await fetch(
      `https://data.alpaca.markets/v2/stocks/bars/latest?symbols=${symbol}&feed=iex`,
      {
        headers: {
          "APCA-API-KEY-ID": key,
          "APCA-API-SECRET-KEY": secret,
        },
        cache: "no-store",
      },
    );

    if (!response.ok) {
      return fallbackPrice(symbol);
    }

    const data = (await response.json()) as { bars?: Record<string, { c?: number; o?: number }> };
    const bar = data.bars?.[symbol];

    if (!bar?.c) {
      return fallbackPrice(symbol);
    }

    return {
      value: bar.c,
      change: bar.o ? (bar.c - bar.o) / bar.o : 0,
    };
  } catch {
    return fallbackPrice(symbol);
  }
}

function fallbackPrice(symbol: string) {
  const seed = Array.from(symbol).reduce((total, letter) => total + letter.charCodeAt(0), 0);

  return {
    value: Number((70 + (seed % 220)).toFixed(2)),
    change: ((seed % 13) - 6) / 100,
  };
}
