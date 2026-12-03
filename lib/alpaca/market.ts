import "server-only";

import { alpacaDataFetch, alpacaTradingFetch } from "@/lib/alpaca/client";
import type {
  AlpacaAsset,
  AlpacaBar,
  AlpacaBarsResponse,
  AlpacaQuote,
  AlpacaTrade,
  GetBarsParams,
  LatestQuote,
  LatestTrade,
  MarketCalendarDay,
  MarketCalendarParams,
  MarketClock,
  NormalizedBar,
  SearchAsset,
} from "@/lib/alpaca/types";

/** Searches active tradable Alpaca assets by symbol or name. */
export async function searchAssets(query: string): Promise<SearchAsset[]> {
  const normalized = query.trim().toUpperCase();
  const assets = await alpacaTradingFetch<AlpacaAsset[]>("/v2/assets?status=active");

  return assets
    .filter((asset) => asset.tradable)
    .filter((asset) => {
      if (!normalized) return true;
      return asset.symbol.toUpperCase().includes(normalized) || asset.name.toUpperCase().includes(normalized);
    });
}

/** Fetches one asset record by symbol. */
export async function getAsset(symbol: string): Promise<AlpacaAsset> {
  return alpacaTradingFetch<AlpacaAsset>(`/v2/assets/${encodeURIComponent(symbol.toUpperCase())}`);
}

/** Fetches historical stock bars from Alpaca's market-data API. */
export async function getBars(symbol: string, params: GetBarsParams): Promise<NormalizedBar[]> {
  const searchParams = new URLSearchParams({
    timeframe: params.timeframe,
    feed: "iex",
    adjustment: "all",
  });

  if (params.start) searchParams.set("start", params.start);
  if (params.end) searchParams.set("end", params.end);
  if (params.limit) searchParams.set("limit", String(params.limit));

  const response = await alpacaDataFetch<AlpacaBarsResponse>(
    `/v2/stocks/${encodeURIComponent(symbol.toUpperCase())}/bars?${searchParams.toString()}`,
  );

  return (response.bars ?? []).map(normalizeBar);
}

/** Fetches the latest stock bid and ask quote. */
export async function getLatestQuote(symbol: string): Promise<LatestQuote> {
  const response = await alpacaDataFetch<{ quote: AlpacaQuote }>(
    `/v2/stocks/${encodeURIComponent(symbol.toUpperCase())}/quotes/latest?feed=iex`,
  );

  return {
    symbol: symbol.toUpperCase(),
    bidPrice: response.quote.bp,
    askPrice: response.quote.ap,
    bidSize: response.quote.bs,
    askSize: response.quote.as,
    timestamp: response.quote.t,
  };
}

/** Fetches the latest stock trade price and size. */
export async function getLatestTrade(symbol: string): Promise<LatestTrade> {
  const response = await alpacaDataFetch<{ trade: AlpacaTrade }>(
    `/v2/stocks/${encodeURIComponent(symbol.toUpperCase())}/trades/latest?feed=iex`,
  );

  return {
    symbol: symbol.toUpperCase(),
    price: response.trade.p,
    size: response.trade.s,
    timestamp: response.trade.t,
  };
}

/** Fetches market calendar sessions for an optional start/end date range. */
export async function getMarketCalendar(params: MarketCalendarParams = {}): Promise<MarketCalendarDay[]> {
  const searchParams = new URLSearchParams();

  if (params.start) searchParams.set("start", params.start);
  if (params.end) searchParams.set("end", params.end);

  const suffix = searchParams.size ? `?${searchParams.toString()}` : "";
  return alpacaTradingFetch<MarketCalendarDay[]>(`/v2/calendar${suffix}`);
}

/** Fetches the current market clock, including open state and next session boundaries. */
export async function getMarketClock(): Promise<MarketClock> {
  return alpacaTradingFetch<MarketClock>("/v2/clock");
}

function normalizeBar(bar: AlpacaBar): NormalizedBar {
  return {
    time: Math.floor(new Date(bar.t).getTime() / 1000),
    open: bar.o,
    high: bar.h,
    low: bar.l,
    close: bar.c,
    volume: bar.v,
  };
}
