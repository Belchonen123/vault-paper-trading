import "server-only";

import { alpacaDataFetch, alpacaTradingFetch } from "@/lib/alpaca/client";
import { fallbackCryptoAssets, fromRouteSymbol, getCryptoBase } from "@/lib/assets";

export type CryptoAsset = {
  symbol: string;
  name: string;
  tradable: boolean;
};

export type CryptoBar = {
  simulated?: true;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type CryptoQuote = {
  simulated?: true;
  symbol: string;
  bidPrice: number;
  askPrice: number;
  timestamp: string;
};

export type CryptoTrade = {
  simulated?: true;
  symbol: string;
  price: number;
  size: number;
  timestamp: string;
};

/** Fetches active, tradable crypto assets from Alpaca. */
export async function getCryptoAssets(): Promise<CryptoAsset[]> {
  try {
    const assets = await alpacaTradingFetch<Array<Record<string, unknown>>>(
      "/v2/assets?asset_class=crypto&status=active",
    );

    return assets
      .filter((asset) => asset.tradable !== false)
      .map((asset) => ({
        symbol: normalizeCryptoSymbol(String(asset.symbol ?? "")),
        name: String(asset.name ?? asset.symbol ?? ""),
        tradable: Boolean(asset.tradable ?? true),
      }))
      .filter((asset) => asset.symbol.includes("/"));
  } catch {
    return fallbackCryptoAssets.map((asset) => ({
      symbol: asset.symbol,
      name: asset.name,
      tradable: true,
    }));
  }
}

/** Fetches historical crypto bars from Alpaca's v1beta3 crypto data API. */
export async function getCryptoBars(
  symbol: string,
  timeframe: string,
  start: string,
  end: string,
): Promise<CryptoBar[]> {
  const normalized = fromRouteSymbol(symbol);
  const params = new URLSearchParams({
    symbols: normalized,
    timeframe,
    start,
    end,
    limit: "10000",
  });

  try {
    const data = await alpacaCryptoFetch<{
      bars?: Record<string, Array<{ t?: string; o?: number; h?: number; l?: number; c?: number; v?: number }>>;
    }>(`/v1beta3/crypto/us/bars?${params.toString()}`);

    return (data.bars?.[normalized] ?? []).map((bar) => ({
      time: Math.floor(new Date(bar.t ?? Date.now()).getTime() / 1000),
      open: Number(bar.o ?? 0),
      high: Number(bar.h ?? 0),
      low: Number(bar.l ?? 0),
      close: Number(bar.c ?? 0),
      volume: Number(bar.v ?? 0),
    }));
  } catch {
    return createFallbackCryptoBars(normalized);
  }
}

/** Fetches the latest crypto bid/ask quote. */
export async function getCryptoLatestQuote(symbol: string): Promise<CryptoQuote> {
  const normalized = fromRouteSymbol(symbol);

  try {
    const data = await alpacaCryptoFetch<{
      quotes?: Record<string, { bp?: number; ap?: number; t?: string }>;
    }>(`/v1beta3/crypto/us/latest/quotes?symbols=${encodeURIComponent(normalized)}`);
    const quote = data.quotes?.[normalized];

    if (!quote?.bp || !quote.ap || quote.bp <= 0 || quote.ap <= 0) {
      return createFallbackCryptoQuote(normalized);
    }

    return {
      symbol: normalized,
      bidPrice: Number(quote.bp ?? 0),
      askPrice: Number(quote.ap ?? 0),
      timestamp: quote.t ?? new Date().toISOString(),
    };
  } catch {
    return createFallbackCryptoQuote(normalized);
  }
}

/** Fetches the latest crypto trade. */
export async function getCryptoLatestTrade(symbol: string): Promise<CryptoTrade> {
  const normalized = fromRouteSymbol(symbol);

  try {
    const data = await alpacaCryptoFetch<{
      trades?: Record<string, { p?: number; s?: number; t?: string }>;
    }>(`/v1beta3/crypto/us/latest/trades?symbols=${encodeURIComponent(normalized)}`);
    const trade = data.trades?.[normalized];

    if (!trade?.p || trade.p <= 0) {
      return createFallbackCryptoTrade(normalized);
    }

    return {
      symbol: normalized,
      price: Number(trade.p ?? 0),
      size: Number(trade.s ?? 0),
      timestamp: trade.t ?? new Date().toISOString(),
    };
  } catch {
    return createFallbackCryptoTrade(normalized);
  }
}

/** Places a paper crypto order through Alpaca's shared order endpoint. */
export async function placeCryptoOrder({
  symbol,
  side,
  type,
  timeInForce,
  qty,
  notional,
}: {
  symbol: string;
  side: "buy" | "sell";
  type: "market" | "limit";
  timeInForce: "day" | "ioc";
  qty?: string;
  notional?: string;
}) {
  return alpacaTradingFetch("/v2/orders", {
    method: "POST",
    body: JSON.stringify({
      symbol: fromRouteSymbol(symbol),
      side,
      type,
      time_in_force: timeInForce,
      qty,
      notional,
    }),
  });
}

function alpacaCryptoFetch<T>(path: string, init?: RequestInit): Promise<T> {
  return alpacaDataFetch<T>(path, init);
}

function normalizeCryptoSymbol(symbol: string) {
  const normalized = symbol.toUpperCase();

  if (normalized.includes("/")) {
    return normalized;
  }

  if (normalized.endsWith("USD")) {
    return `${normalized.slice(0, -3)}/USD`;
  }

  return `${normalized}/USD`;
}

function createFallbackCryptoQuote(symbol: string): CryptoQuote {
  const trade = createFallbackCryptoTrade(symbol);

  return {
    symbol,
    simulated: true,
    bidPrice: Number((trade.price * 0.9996).toFixed(trade.price < 1 ? 6 : 2)),
    askPrice: Number((trade.price * 1.0004).toFixed(trade.price < 1 ? 6 : 2)),
    timestamp: trade.timestamp,
  };
}

function createFallbackCryptoTrade(symbol: string): CryptoTrade {
  const base = getCryptoBase(symbol);
  const seed = Array.from(base).reduce((total, letter) => total + letter.charCodeAt(0), 0);
  const anchors: Record<string, number> = {
    BTC: 98432.51,
    ETH: 5420.18,
    SOL: 214.42,
    DOGE: 0.21734,
    SHIB: 0.000023,
    USDC: 1,
    USDT: 1,
  };
  const anchor = anchors[base] ?? 10 + (seed % 180);

  return {
    symbol: fromRouteSymbol(symbol),
    simulated: true,
    price: Number((anchor * (1 + Math.sin(seed + Date.now() / 60000) * 0.006)).toFixed(anchor < 1 ? 6 : 2)),
    size: Number((0.01 + (seed % 12) / 10).toFixed(6)),
    timestamp: new Date().toISOString(),
  };
}

function createFallbackCryptoBars(symbol: string): CryptoBar[] {
  const trade = createFallbackCryptoTrade(symbol);
  const now = Math.floor(Date.now() / 1000);
  let previous = trade.price * 0.985;

  return Array.from({ length: 96 }, (_, index) => {
    const open = previous;
    const close = Math.max(0.000001, open * (1 + Math.sin(index / 5) * 0.003 + 0.0008));
    const high = Math.max(open, close) * 1.004;
    const low = Math.min(open, close) * 0.996;
    previous = close;

    return {
      simulated: true,
      time: now - (95 - index) * 900,
      open: Number(open.toFixed(close < 1 ? 6 : 2)),
      high: Number(high.toFixed(close < 1 ? 6 : 2)),
      low: Number(low.toFixed(close < 1 ? 6 : 2)),
      close: Number(close.toFixed(close < 1 ? 6 : 2)),
      volume: Math.round(1200 + Math.abs(Math.sin(index)) * 9000),
    };
  });
}
