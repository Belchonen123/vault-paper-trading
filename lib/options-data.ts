import { AlpacaError } from "@/lib/alpaca/errors";
import {
  buildOptionSymbol,
  getOptionBars,
  getOptionChainSnapshots,
  getOptionContracts,
  getOptionSnapshot,
  parseOptionSymbol,
} from "@/lib/alpaca/options";
import type { NormalizedBar, OptionContract, OptionSnapshot } from "@/lib/alpaca/types";
import { getLatestTrade } from "@/lib/alpaca/market";
import { getStockDetailData, type StockBar } from "@/lib/stock-data";
import { logServerError } from "@/lib/logger";

export type OptionsExpiration = {
  date: string;
  label: string;
  days: number;
};

export type OptionChainRow = {
  strike: number;
  isAtm: boolean;
  call: OptionContractQuote | null;
  put: OptionContractQuote | null;
};

export type OptionContractQuote = OptionContract & {
  snapshot: OptionSnapshot;
  intrinsic: "itm" | "otm" | "atm";
};

export type OptionsChainData = {
  underlying: string;
  spotPrice: number;
  expirations: OptionsExpiration[];
  selectedExpiration: string;
  rows: OptionChainRow[];
  source: "alpaca" | "fallback";
};

export type OptionContractDetailData = {
  contract: OptionContract;
  parsed: NonNullable<ReturnType<typeof parseOptionSymbol>>;
  snapshot: OptionSnapshot;
  bars: StockBar[];
};

/** Builds an option chain with expirations, paired call/put rows, snapshots, and ATM metadata. */
export async function getOptionsChainData(
  underlying: string,
  expiration?: string | null,
  nearTheMoney = true,
): Promise<OptionsChainData> {
  const normalized = underlying.toUpperCase();
  const spotPrice = await getUnderlyingSpot(normalized);
  const expirations = createExpirationSchedule();
  const selectedExpiration = expiration || expirations.find((item) => item.days > 7)?.date || expirations[0].date;
  const strikeRange = nearTheMoney ? createStrikeRange(spotPrice, 12) : null;

  try {
    const [contracts, snapshots] = await Promise.all([
      getOptionContracts(
        normalized,
        selectedExpiration,
        undefined,
        strikeRange?.min,
        strikeRange?.max,
      ),
      getOptionChainSnapshots(normalized, {
        expiration: selectedExpiration,
        strike_gte: strikeRange?.min,
        strike_lte: strikeRange?.max,
      }).catch(() => ({})),
    ]);

    if (contracts.length > 0) {
      return {
        underlying: normalized,
        spotPrice,
        expirations: mergeExpirations(expirations, contracts),
        selectedExpiration,
        rows: pairContracts(contracts, snapshots, spotPrice),
        source: "alpaca",
      };
    }
  } catch (error) {
    if (!(error instanceof AlpacaError && [401, 403, 404].includes(error.statusCode ?? 0))) {
      logServerError(error, {
        route: "options-chain",
        action: "getOptionsChainData",
        symbol: normalized,
      });
    }
  }

  const fallbackContracts = createFallbackContracts(normalized, selectedExpiration, spotPrice, nearTheMoney ? 10 : 22);

  return {
    underlying: normalized,
    spotPrice,
    expirations,
    selectedExpiration,
    rows: pairContracts(fallbackContracts, createFallbackSnapshots(fallbackContracts, spotPrice), spotPrice),
    source: "fallback",
  };
}

/** Builds detail data for the selected contract drawer, including greeks and a 30-day mini chart. */
export async function getOptionContractDetailData(symbol: string): Promise<OptionContractDetailData> {
  const optionSymbol = symbol.toUpperCase();
  const parsed = parseOptionSymbol(optionSymbol);

  if (!parsed) {
    throw new Error("Invalid option symbol.");
  }

  try {
    const [snapshot, bars] = await Promise.all([
      getOptionSnapshot(optionSymbol),
      getRecentOptionBars(optionSymbol),
    ]);

    return {
      contract: {
        id: optionSymbol,
        symbol: optionSymbol,
        name: `${parsed.underlying} ${parsed.expiration} ${parsed.strike} ${parsed.type}`,
        underlying: parsed.underlying,
        expiration: parsed.expiration,
        type: parsed.type,
        strike: parsed.strike,
        size: 100,
        openInterest: snapshot.openInterest,
        closePrice: snapshot.lastPrice,
        tradable: true,
      },
      parsed,
      snapshot,
      bars: bars.length > 0 ? bars : createFallbackOptionBars(optionSymbol, snapshot.lastPrice || 2.45),
    };
  } catch {
    const spot = await getUnderlyingSpot(parsed.underlying);
    const contract = createFallbackContract(parsed.underlying, parsed.expiration, parsed.type, parsed.strike, spot);
    const snapshot = createFallbackSnapshot(contract, spot);

    return {
      contract,
      parsed,
      snapshot,
      bars: createFallbackOptionBars(optionSymbol, snapshot.lastPrice || 2.45),
    };
  }
}

function pairContracts(
  contracts: OptionContract[],
  snapshots: Record<string, OptionSnapshot>,
  spotPrice: number,
) {
  const byStrike = new Map<number, { call: OptionContractQuote | null; put: OptionContractQuote | null }>();
  const atmStrike = contracts.reduce((closest, contract) => (
    Math.abs(contract.strike - spotPrice) < Math.abs(closest - spotPrice) ? contract.strike : closest
  ), contracts[0]?.strike ?? spotPrice);

  contracts.forEach((contract) => {
    const current = byStrike.get(contract.strike) ?? { call: null, put: null };
    const snapshot = snapshots[contract.symbol] ?? createFallbackSnapshot(contract, spotPrice);
    const quote: OptionContractQuote = {
      ...contract,
      snapshot,
      intrinsic: getMoneyness(contract, spotPrice, atmStrike),
    };

    if (contract.type === "call") {
      current.call = quote;
    } else {
      current.put = quote;
    }
    byStrike.set(contract.strike, current);
  });

  return Array.from(byStrike.entries())
    .sort(([left], [right]) => left - right)
    .map(([strike, pair]) => ({
      strike,
      isAtm: strike === atmStrike,
      call: pair.call,
      put: pair.put,
    }));
}

function getMoneyness(contract: OptionContract, spotPrice: number, atmStrike: number): "itm" | "otm" | "atm" {
  if (contract.strike === atmStrike) {
    return "atm";
  }

  if (contract.type === "call") {
    return contract.strike < spotPrice ? "itm" : "otm";
  }

  return contract.strike > spotPrice ? "itm" : "otm";
}

async function getUnderlyingSpot(symbol: string) {
  try {
    const trade = await getLatestTrade(symbol);
    if (trade.price > 0) {
      return trade.price;
    }
  } catch {
    // Fall through to stock detail fallback.
  }

  try {
    const detail = await getStockDetailData(symbol);
    return detail.quote.c || 200;
  } catch {
    return 200;
  }
}

async function getRecentOptionBars(symbol: string): Promise<StockBar[]> {
  const end = new Date();
  const start = new Date(end);
  start.setDate(end.getDate() - 30);
  const bars = await getOptionBars(symbol, "1Day", start.toISOString(), end.toISOString());

  return bars.map(normalizeOptionBar);
}

function normalizeOptionBar(bar: NormalizedBar): StockBar {
  return {
    time: bar.time,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume,
  };
}

function createExpirationSchedule(): OptionsExpiration[] {
  const now = new Date();
  const dates: Date[] = [];
  const cursor = nextFriday(now);

  for (let index = 0; index < 8; index += 1) {
    dates.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 7);
  }

  [2, 5, 8].forEach((monthOffset) => {
    const monthly = thirdFriday(new Date(now.getFullYear(), now.getMonth() + monthOffset, 1));
    dates.push(monthly);
  });

  return dedupeDates(dates)
    .sort((left, right) => left.getTime() - right.getTime())
    .slice(0, 9)
    .map((date) => {
      const days = Math.max(0, Math.ceil((startOfDay(date).getTime() - startOfDay(now).getTime()) / 86_400_000));
      return {
        date: toIsoDate(date),
        label: `${date.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
        })} (${days}d)`,
        days,
      };
    });
}

function mergeExpirations(base: OptionsExpiration[], contracts: OptionContract[]) {
  const dates = new Set(base.map((item) => item.date));
  const extra = contracts
    .map((contract) => contract.expiration)
    .filter((date) => !dates.has(date))
    .map((date) => {
      const expires = new Date(`${date}T00:00:00`);
      const days = Math.max(0, Math.ceil((startOfDay(expires).getTime() - startOfDay(new Date()).getTime()) / 86_400_000));

      return {
        date,
        label: `${expires.toLocaleDateString("en-US", { month: "short", day: "numeric" })} (${days}d)`,
        days,
      };
    });

  return [...base, ...extra].sort((left, right) => left.date.localeCompare(right.date));
}

function createStrikeRange(spot: number, count: number) {
  const increment = spot > 500 ? 10 : spot > 150 ? 5 : spot > 40 ? 2.5 : 1;
  const atm = Math.round(spot / increment) * increment;

  return {
    min: Math.max(increment, atm - increment * count),
    max: atm + increment * count,
    increment,
    atm,
  };
}

function createFallbackContracts(
  underlying: string,
  expiration: string,
  spotPrice: number,
  strikeCount: number,
) {
  const range = createStrikeRange(spotPrice, strikeCount);
  const strikes = Array.from({ length: strikeCount * 2 + 1 }, (_, index) =>
    Number((range.atm + (index - strikeCount) * range.increment).toFixed(2)),
  ).filter((strike) => strike > 0);

  return strikes.flatMap((strike) => [
    createFallbackContract(underlying, expiration, "call", strike, spotPrice),
    createFallbackContract(underlying, expiration, "put", strike, spotPrice),
  ]);
}

function createFallbackContract(
  underlying: string,
  expiration: string,
  type: "call" | "put",
  strike: number,
  spotPrice: number,
): OptionContract {
  const symbol = buildOptionSymbol({ underlying, expiration, type, strike });
  const intrinsic = type === "call" ? Math.max(spotPrice - strike, 0) : Math.max(strike - spotPrice, 0);

  return {
    id: symbol,
    symbol,
    name: `${underlying} ${expiration} ${strike} ${type}`,
    underlying,
    expiration,
    type,
    strike,
    size: 100,
    openInterest: Math.round(400 + Math.abs(strike - spotPrice) * 12),
    closePrice: Math.max(0.05, intrinsic + 1.25),
    tradable: true,
  };
}

function createFallbackSnapshots(contracts: OptionContract[], spotPrice: number) {
  return Object.fromEntries(contracts.map((contract) => [contract.symbol, createFallbackSnapshot(contract, spotPrice)]));
}

function createFallbackSnapshot(contract: OptionContract, spotPrice: number): OptionSnapshot {
  const distance = Math.abs(contract.strike - spotPrice) / Math.max(spotPrice, 1);
  const intrinsic = contract.type === "call"
    ? Math.max(spotPrice - contract.strike, 0)
    : Math.max(contract.strike - spotPrice, 0);
  const timeValue = Math.max(0.15, 3.5 * Math.exp(-distance * 14));
  const mid = Number((intrinsic + timeValue).toFixed(2));

  return {
    symbol: contract.symbol,
    bidPrice: Math.max(0.01, Number((mid - 0.05).toFixed(2))),
    askPrice: Number((mid + 0.05).toFixed(2)),
    bidSize: 20,
    askSize: 18,
    lastPrice: mid,
    lastSize: 1,
    volume: Math.round(30 + (1 - Math.min(distance, 0.9)) * 900),
    openInterest: contract.openInterest,
    impliedVolatility: Number((0.24 + distance).toFixed(4)),
    greeks: {
      delta: contract.type === "call" ? Number((0.5 - distance).toFixed(3)) : Number((-0.5 + distance).toFixed(3)),
      gamma: Number((0.04 * Math.max(0.1, 1 - distance)).toFixed(3)),
      theta: Number((-0.04 - distance / 10).toFixed(3)),
      vega: Number((0.12 * Math.max(0.2, 1 - distance)).toFixed(3)),
      rho: Number(((contract.type === "call" ? 0.02 : -0.02) * Math.max(0.2, 1 - distance)).toFixed(3)),
    },
    timestamp: new Date().toISOString(),
  };
}

function createFallbackOptionBars(symbol: string, basePrice: number) {
  const seed = Array.from(symbol).reduce((total, letter) => total + letter.charCodeAt(0), 0);
  const now = Math.floor(Date.now() / 1000);
  let previous = Math.max(0.05, basePrice);

  return Array.from({ length: 30 }, (_, index) => {
    const drift = Math.sin(index / 3 + seed) * 0.16 + index * 0.01;
    const open = previous;
    const close = Math.max(0.01, open + drift);
    previous = close;

    return {
      time: now - (29 - index) * 86_400,
      open,
      high: Math.max(open, close) + 0.12,
      low: Math.max(0.01, Math.min(open, close) - 0.12),
      close,
      volume: Math.round(100 + Math.abs(Math.sin(index + seed)) * 900),
    };
  });
}

function nextFriday(date: Date) {
  const next = new Date(date);
  const daysUntilFriday = (5 - next.getDay() + 7) % 7 || 7;
  next.setDate(next.getDate() + daysUntilFriday);
  return startOfDay(next);
}

function thirdFriday(date: Date) {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const firstFridayOffset = (5 - first.getDay() + 7) % 7;
  return startOfDay(new Date(first.getFullYear(), first.getMonth(), 1 + firstFridayOffset + 14));
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function toIsoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dedupeDates(dates: Date[]) {
  const seen = new Set<string>();
  return dates.filter((date) => {
    const key = toIsoDate(date);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
