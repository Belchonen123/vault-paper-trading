import {
  AlpacaError,
  getAccount,
  getCachedAccount,
  getCachedHistory,
  getCachedPositions,
  getPortfolioHistory,
  getPositions,
  getSafeAlpacaMessage,
  type Account,
  type AlpacaStatus,
  type PortfolioPoint,
  type PortfolioRange,
  type Position,
} from "@/lib/alpaca/client";
import type { AssetClass } from "@/lib/assets";
import { logServerError } from "@/lib/logger";
import { getMarketStatus, type MarketStatus } from "@/lib/market-status";

export type DashboardSimulation =
  | "market-closed"
  | "alpaca-down"
  | "rate-limit"
  | "invalid-keys"
  | "zero-buying-power";

export type DashboardSnapshot = {
  account: Account;
  history: PortfolioPoint[];
  positions: Position[];
  range: PortfolioRange;
  assetClass: AssetClass;
  allocation: {
    stocksValue: number;
    cryptoValue: number;
    cashValue: number;
  };
  updatedAt: string;
  market: MarketStatus;
  alpaca: {
    status: AlpacaStatus;
    message: string | null;
    isUsingCachedData: boolean;
  };
};

export async function getDashboardSnapshot(
  range: PortfolioRange = "1D",
  simulate?: DashboardSimulation | null,
  assetClass: AssetClass = "stocks",
): Promise<DashboardSnapshot> {
  const market = await getMarketStatus();
  const simulatedError = getSimulatedAlpacaError(simulate);

  try {
    if (simulatedError) {
      throw simulatedError;
    }

    const [account, history, positions] = await Promise.all([
      getAccount(),
      getPortfolioHistory(range),
      getPositions(),
    ]);

    const adjustedAccount =
      simulate === "zero-buying-power" ? { ...account, buyingPower: 0 } : account;

    return {
      account: adjustedAccount,
      history: history.length >= 2 ? history : createFlatHistory(range, adjustedAccount.equity),
      positions: filterPositions(positions, assetClass),
      range,
      assetClass,
      allocation: createAllocation(adjustedAccount, positions),
      updatedAt: new Date().toISOString(),
      market: simulate === "market-closed" ? forceClosedMarket(market) : market,
      alpaca: {
        status: "ok",
        message: null,
        isUsingCachedData: false,
      },
    };
  } catch (error) {
    const status = error instanceof AlpacaError ? error.status : "down";
    logServerError(error, {
      route: "/api/dashboard",
      action: "getDashboardSnapshot",
      status: error instanceof AlpacaError ? error.httpStatus : undefined,
    });

    const account = simulate === "zero-buying-power"
      ? { ...getCachedAccount(), buyingPower: 0 }
      : getCachedAccount();

    return {
      account,
      history: getCachedHistory(range),
      positions: filterPositions(getCachedPositions(), assetClass),
      range,
      assetClass,
      allocation: createAllocation(account, getCachedPositions()),
      updatedAt: new Date().toISOString(),
      market: simulate === "market-closed" ? forceClosedMarket(market) : market,
      alpaca: {
        status,
        message: getSafeAlpacaMessage(status),
        isUsingCachedData: true,
      },
    };
  }
}

function filterPositions(positions: Position[], assetClass: AssetClass) {
  if (assetClass === "all") {
    return positions;
  }

  if (assetClass === "stocks") {
    return positions.filter((position) => position.assetClass === "stocks" || position.assetClass === "options");
  }

  return positions.filter((position) => position.assetClass === assetClass);
}

function createAllocation(account: Account, positions: Position[]) {
  const stocksValue = positions
    .filter((position) => position.assetClass === "stocks" || position.assetClass === "options")
    .reduce((total, position) => total + position.marketValue, 0);
  const cryptoValue = positions
    .filter((position) => position.assetClass === "crypto")
    .reduce((total, position) => total + position.marketValue, 0);

  return {
    stocksValue,
    cryptoValue,
    cashValue: account.cash,
  };
}

export function parsePortfolioRange(value: string | null): PortfolioRange {
  const ranges: PortfolioRange[] = ["1D", "1W", "1M", "3M", "1Y", "ALL"];

  return ranges.find((range) => range === value) ?? "1D";
}

export function parseDashboardSimulation(value: string | null): DashboardSimulation | null {
  const simulations: DashboardSimulation[] = [
    "market-closed",
    "alpaca-down",
    "rate-limit",
    "invalid-keys",
    "zero-buying-power",
  ];

  return simulations.find((simulation) => simulation === value) ?? null;
}

function getSimulatedAlpacaError(simulate?: DashboardSimulation | null) {
  if (simulate === "alpaca-down") {
    return new AlpacaError({ status: "down", message: "Simulated Alpaca outage.", statusCode: 503 });
  }

  if (simulate === "rate-limit") {
    return new AlpacaError({ status: "rate_limited", message: "Simulated Alpaca rate limit.", statusCode: 429 });
  }

  if (simulate === "invalid-keys") {
    return new AlpacaError({ status: "invalid_keys", message: "Simulated invalid Alpaca keys.", statusCode: 401 });
  }

  return null;
}

function forceClosedMarket(market: MarketStatus): MarketStatus {
  return {
    ...market,
    isOpen: false,
    nextOpen: market.nextOpen,
    nextOpenLabel: market.nextOpenLabel,
  };
}

function createFlatHistory(range: PortfolioRange, equity: number): PortfolioPoint[] {
  const pointCount: Record<PortfolioRange, number> = {
    "1D": 78,
    "1W": 84,
    "1M": 30,
    "3M": 90,
    "1Y": 252,
    ALL: 365,
  };
  const stepSeconds: Record<PortfolioRange, number> = {
    "1D": 300,
    "1W": 3600,
    "1M": 86400,
    "3M": 86400,
    "1Y": 86400,
    ALL: 86400,
  };
  const count = pointCount[range];
  const now = Math.floor(Date.now() / 1000);

  return Array.from({ length: count }, (_, index) => ({
    time: now - (count - index - 1) * stepSeconds[range],
    value: equity,
  }));
}
