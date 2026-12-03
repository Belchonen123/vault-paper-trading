import "server-only";

import { alpacaDataFetch, alpacaTradingFetch, toNumber } from "@/lib/alpaca/client";
import type {
  AlpacaBar,
  AlpacaOptionChainResponse,
  AlpacaOptionContract,
  AlpacaOptionSnapshot,
  AlpacaOptionSnapshotResponse,
  AlpacaOrder,
  NormalizedBar,
  OptionContract,
  OptionSnapshot,
  ParsedOptionSymbol,
  PlaceOptionOrderInput,
} from "@/lib/alpaca/types";

type ContractResponse = {
  option_contracts?: AlpacaOptionContract[];
  page_token?: string | null;
  limit?: number;
};

type GetOptionContractsParams = {
  expiration?: string;
  type?: "call" | "put";
  strike_gte?: number;
  strike_lte?: number;
};

/** Lists tradable option contracts for an underlying symbol, optionally filtered by expiration, type, and strike range. */
export async function getOptionContracts(
  underlying: string,
  expiration?: string,
  type?: "call" | "put",
  strike_gte?: number,
  strike_lte?: number,
): Promise<OptionContract[]> {
  const contracts = await fetchContractsPage(underlying, {
    expiration,
    type,
    strike_gte,
    strike_lte,
  });

  return contracts.map(normalizeContract).filter((contract) => contract.tradable);
}

/** Fetches the latest quote, trade, greeks, implied volatility, and open interest for one option contract. */
export async function getOptionSnapshot(option_symbol: string): Promise<OptionSnapshot> {
  const symbol = option_symbol.toUpperCase();
  const params = new URLSearchParams({
    symbols: symbol,
    feed: "indicative",
  });
  const response = await alpacaDataFetch<AlpacaOptionSnapshotResponse>(
    `/v1beta1/options/snapshots?${params.toString()}`,
  );
  const snapshot = response.snapshots?.[symbol];

  return normalizeSnapshot(symbol, snapshot);
}

/** Fetches historical option bars for a contract symbol. */
export async function getOptionBars(
  option_symbol: string,
  timeframe: string,
  start: string,
  end: string,
): Promise<NormalizedBar[]> {
  const symbol = option_symbol.toUpperCase();
  const params = new URLSearchParams({
    symbols: symbol,
    timeframe,
    start,
    end,
    limit: "1000",
    sort: "asc",
    feed: "indicative",
  });
  const response = await alpacaDataFetch<{ bars?: Record<string, AlpacaBar[]> }>(
    `/v1beta1/options/bars?${params.toString()}`,
  );

  return (response.bars?.[symbol] ?? []).map((bar) => ({
    time: Math.floor(new Date(bar.t).getTime() / 1000),
    open: bar.o,
    high: bar.h,
    low: bar.l,
    close: bar.c,
    volume: bar.v,
  }));
}

/** Submits a single-leg option order to Alpaca using the standard paper orders endpoint. */
export async function placeOptionOrder(input: PlaceOptionOrderInput): Promise<AlpacaOrder> {
  const qty = Number(input.qty);

  if (!Number.isInteger(qty) || qty <= 0) {
    throw new Error("Options quantity must be a positive whole number.");
  }

  return alpacaTradingFetch<AlpacaOrder>("/v2/orders", {
    method: "POST",
    body: JSON.stringify({
      symbol: input.option_symbol.toUpperCase(),
      qty: input.qty,
      side: input.side,
      type: input.type,
      time_in_force: input.time_in_force,
      limit_price: input.limit_price,
    }),
  });
}

/** Decodes an OCC-style option symbol such as AAPL250620C00200000. */
export function parseOptionSymbol(symbol: string): ParsedOptionSymbol | null {
  const normalized = symbol.trim().toUpperCase();
  const match = normalized.match(/^([A-Z]{1,6})(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/);

  if (!match) {
    return null;
  }

  const [, underlying, year, month, day, optionType, strikeText] = match;
  const fullYear = 2000 + Number(year);

  return {
    underlying,
    expiration: `${fullYear}-${month}-${day}`,
    type: optionType === "C" ? "call" : "put",
    strike: Number(strikeText) / 1000,
  };
}

/** Builds an OCC-style option symbol from underlying, expiration, type, and strike. */
export function buildOptionSymbol(input: ParsedOptionSymbol): string {
  const expiration = input.expiration.replaceAll("-", "").slice(2);
  const type = input.type === "call" ? "C" : "P";
  const strike = Math.round(input.strike * 1000).toString().padStart(8, "0");

  return `${input.underlying.toUpperCase()}${expiration}${type}${strike}`;
}

/** Fetches a chain snapshot for one underlying, including quotes and greeks for matching contracts. */
export async function getOptionChainSnapshots(
  underlying: string,
  params: GetOptionContractsParams,
): Promise<Record<string, OptionSnapshot>> {
  const searchParams = new URLSearchParams({
    feed: "indicative",
    limit: "1000",
  });

  if (params.expiration) searchParams.set("expiration_date", params.expiration);
  if (params.type) searchParams.set("type", params.type);
  if (params.strike_gte !== undefined) searchParams.set("strike_price_gte", String(params.strike_gte));
  if (params.strike_lte !== undefined) searchParams.set("strike_price_lte", String(params.strike_lte));

  const response = await alpacaDataFetch<AlpacaOptionChainResponse>(
    `/v1beta1/options/snapshots/${encodeURIComponent(underlying.toUpperCase())}?${searchParams.toString()}`,
  );

  return Object.fromEntries(
    Object.entries(response.snapshots ?? {}).map(([symbol, snapshot]) => [
      symbol,
      normalizeSnapshot(symbol, snapshot),
    ]),
  );
}

async function fetchContractsPage(underlying: string, params: GetOptionContractsParams) {
  const searchParams = new URLSearchParams({
    underlying_symbols: underlying.toUpperCase(),
    status: "active",
    limit: "1000",
  });

  if (params.expiration) searchParams.set("expiration_date", params.expiration);
  if (params.type) searchParams.set("type", params.type);
  if (params.strike_gte !== undefined) searchParams.set("strike_price_gte", String(params.strike_gte));
  if (params.strike_lte !== undefined) searchParams.set("strike_price_lte", String(params.strike_lte));

  const response = await alpacaTradingFetch<ContractResponse>(
    `/v2/options/contracts?${searchParams.toString()}`,
  );

  return response.option_contracts ?? [];
}

function normalizeContract(contract: AlpacaOptionContract): OptionContract {
  return {
    id: contract.id,
    symbol: contract.symbol,
    name: contract.name,
    underlying: contract.underlying_symbol,
    expiration: contract.expiration_date,
    type: contract.type,
    strike: toNumber(contract.strike_price),
    size: toNumber(contract.size || 100) || 100,
    openInterest: toNumber(contract.open_interest),
    closePrice: toNumber(contract.close_price),
    tradable: Boolean(contract.tradable) && contract.status === "active",
  };
}

function normalizeSnapshot(symbol: string, snapshot?: AlpacaOptionSnapshot): OptionSnapshot {
  const quote = snapshot?.latestQuote;
  const trade = snapshot?.latestTrade;

  return {
    symbol,
    bidPrice: toNumber(quote?.bp),
    askPrice: toNumber(quote?.ap),
    bidSize: toNumber(quote?.bs),
    askSize: toNumber(quote?.as),
    lastPrice: toNumber(trade?.p),
    lastSize: toNumber(trade?.s),
    volume: toNumber(snapshot?.dailyBar?.v),
    openInterest: toNumber(snapshot?.openInterest),
    impliedVolatility:
      snapshot?.impliedVolatility === undefined || snapshot.impliedVolatility === null
        ? null
        : toNumber(snapshot.impliedVolatility),
    greeks: {
      delta: toNullableNumber(snapshot?.greeks?.delta),
      gamma: toNullableNumber(snapshot?.greeks?.gamma),
      theta: toNullableNumber(snapshot?.greeks?.theta),
      vega: toNullableNumber(snapshot?.greeks?.vega),
      rho: toNullableNumber(snapshot?.greeks?.rho),
    },
    timestamp: quote?.t ?? trade?.t ?? null,
  };
}

function toNullableNumber(value: unknown) {
  if (value === null || value === undefined) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
