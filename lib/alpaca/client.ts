import "server-only";

import { AlpacaError, getSafeAlpacaMessage } from "@/lib/alpaca/errors";
import type { AlpacaCredentials } from "@/lib/alpaca/types";

export const ALPACA_TRADING_BASE_URL = "https://paper-api.alpaca.markets";
export const ALPACA_DATA_BASE_URL = "https://data.alpaca.markets";

type AlpacaFetchOptions = RequestInit & {
  baseUrl?: string;
  searchParams?: URLSearchParams;
};

/** Reads Alpaca API credentials from server environment variables. */
export function getAlpacaCredentials(): AlpacaCredentials {
  const apiKeyId = process.env.APCA_API_KEY_ID;
  const secretKey = process.env.APCA_API_SECRET_KEY;

  if (!apiKeyId || !secretKey) {
    throw new AlpacaError({
      status: "missing_keys",
      message: "Alpaca keys are not configured.",
    });
  }

  return { apiKeyId, secretKey };
}

/** Returns basic Alpaca client configuration for diagnostics and tests. */
export async function createAlpacaClient() {
  return {
    credentials: getAlpacaCredentials(),
    tradingBaseUrl: ALPACA_TRADING_BASE_URL,
    dataBaseUrl: ALPACA_DATA_BASE_URL,
  };
}

/** Performs an authenticated request against Alpaca and wraps all API errors. */
export async function alpacaFetch<T>(path: string, options: AlpacaFetchOptions = {}): Promise<T> {
  const credentials = getAlpacaCredentials();
  const baseUrl = options.baseUrl ?? ALPACA_TRADING_BASE_URL;
  const url = new URL(path, baseUrl);

  if (options.searchParams) {
    options.searchParams.forEach((value, key) => url.searchParams.set(key, value));
  }

  const response = await fetch(url.toString(), {
    ...options,
    headers: {
      "APCA-API-KEY-ID": credentials.apiKeyId,
      "APCA-API-SECRET-KEY": credentials.secretKey,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    const payload = await readErrorPayload(response);
    throw createAlpacaError(response.status, payload);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

/** Performs an authenticated request against Alpaca paper trading endpoints. */
export function alpacaTradingFetch<T>(path: string, options?: AlpacaFetchOptions) {
  return alpacaFetch<T>(path, {
    ...options,
    baseUrl: ALPACA_TRADING_BASE_URL,
    cache: options?.cache ?? "no-store",
  });
}

/** Performs an authenticated request against Alpaca market-data endpoints. */
export function alpacaDataFetch<T>(path: string, options?: AlpacaFetchOptions) {
  return alpacaFetch<T>(path, {
    ...options,
    baseUrl: ALPACA_DATA_BASE_URL,
    cache: options?.cache ?? "no-store",
  });
}

/** Converts mixed Alpaca numeric strings into finite numbers. */
export function toNumber(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function readErrorPayload(response: Response) {
  try {
    return await response.json();
  } catch {
    return await response.text().catch(() => null);
  }
}

function createAlpacaError(statusCode: number, payload: unknown) {
  if (statusCode === 401 || statusCode === 403) {
    return new AlpacaError({
      status: "invalid_keys",
      statusCode,
      payload,
      message: "Alpaca connection failed. Check your API keys.",
    });
  }

  if (statusCode === 429) {
    return new AlpacaError({
      status: "rate_limited",
      statusCode,
      payload,
      message: "Alpaca rate limit reached. Slow down and retry shortly.",
    });
  }

  return new AlpacaError({
    status: "down",
    statusCode,
    payload,
    message: extractPayloadMessage(payload) ?? "Alpaca is temporarily unavailable.",
  });
}

function extractPayloadMessage(payload: unknown) {
  if (payload && typeof payload === "object" && "message" in payload) {
    const message = (payload as { message?: unknown }).message;
    return typeof message === "string" ? message : null;
  }

  return typeof payload === "string" && payload ? payload : null;
}

export { AlpacaError, getSafeAlpacaMessage };
export type { AlpacaStatus } from "@/lib/alpaca/errors";
export type {
  Account,
  AlpacaAsset,
  AlpacaCredentials,
  AlpacaOrder,
  GetOrdersParams,
  LatestQuote,
  LatestTrade,
  MarketCalendarDay,
  MarketCalendarParams,
  MarketClock,
  OptionContract,
  OptionSnapshot,
  ParsedOptionSymbol,
  PlaceOrderInput,
  PlaceOptionOrderInput,
  PortfolioHistoryPeriod,
  PortfolioHistoryTimeframe,
  PortfolioPoint,
  PortfolioRange,
  Position,
} from "@/lib/alpaca/types";

export { getAccount, getCachedAccount, getCachedHistory, getPortfolioHistory } from "@/lib/alpaca/account";
export { cancelAllOrders, cancelOrder, getOrder, getOrders, placeOrder } from "@/lib/alpaca/orders";
export {
  buildOptionSymbol,
  getOptionBars,
  getOptionChainSnapshots,
  getOptionContracts,
  getOptionSnapshot,
  parseOptionSymbol,
  placeOptionOrder,
} from "@/lib/alpaca/options";
export { getCachedPositions, getPosition, getPositions } from "@/lib/alpaca/positions";
export {
  getAsset,
  getBars,
  getLatestQuote,
  getLatestTrade,
  getMarketCalendar,
  getMarketClock,
  searchAssets,
} from "@/lib/alpaca/market";
