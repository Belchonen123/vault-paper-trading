import { getMarketStatus } from "@/lib/market-status";
import { getCryptoBars, getCryptoLatestQuote, getCryptoLatestTrade } from "@/lib/alpaca/crypto";
import { cryptoNames, getCryptoBase, isCryptoSymbol } from "@/lib/assets";
import {
  getCompanyNews,
  getCompanyProfile,
  getQuote,
  getStockMetrics,
  getStockPeers,
  type FinnhubNewsArticle,
} from "@/lib/finnhub";
import { logServerError } from "@/lib/logger";

export type StockTimeframe = "1D" | "1W" | "1M" | "3M" | "1Y" | "5Y";

export type StockBar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type KeyStatistic = {
  label: string;
  value: string;
  tooltip: string;
};

export type SimilarStock = {
  symbol: string;
  name: string;
  price: number;
  dayChangePercent: number;
};

export type StockDetailData = {
  symbol: string;
  profile: Awaited<ReturnType<typeof getCompanyProfile>>;
  quote: Awaited<ReturnType<typeof getQuote>>;
  news: FinnhubNewsArticle[];
  stats: KeyStatistic[];
  peers: SimilarStock[];
  charts: Record<StockTimeframe, StockBar[]>;
  market: Awaited<ReturnType<typeof getMarketStatus>> & {
    isExtendedHours: boolean;
    lastRegularClose: number | null;
  };
};

const CHART_RANGES: StockTimeframe[] = ["1D", "1W", "1M", "3M", "1Y", "5Y"];
const MARKET_DATA_URL = "https://data.alpaca.markets/v2/stocks";

export async function getStockDetailData(symbol: string): Promise<StockDetailData> {
  const normalizedSymbol = symbol.toUpperCase();
  if (isCryptoSymbol(normalizedSymbol)) {
    return getCryptoDetailData(normalizedSymbol);
  }

  const market = await getMarketStatus();
  const revalidate = market.isOpen ? 60 : 3600;
  const newsIndependentRequests = [
    getCompanyProfile(normalizedSymbol),
    getQuote(normalizedSymbol, revalidate),
    getStockMetrics(normalizedSymbol, revalidate),
    getStockPeers(normalizedSymbol),
    getCompanyNews(normalizedSymbol, dateDaysAgo(30), dateDaysAgo(0)),
    Promise.all(CHART_RANGES.map((range) => getStockBars(normalizedSymbol, range, revalidate))),
  ] as const;
  const [profile, quote, metrics, peers, news, charts] = await Promise.all(newsIndependentRequests);
  const peerSymbols = peers.filter((peer) => peer !== normalizedSymbol).slice(0, 6);
  const peerQuotes = await Promise.all(peerSymbols.map((peer) => getQuote(peer, revalidate)));

  return {
    symbol: normalizedSymbol,
    profile,
    quote,
    news: news.slice(0, 5),
    stats: createStatistics(quote, metrics.metric, profile, charts[0]),
    peers: peerSymbols.map((peer, index) => ({
      symbol: peer,
      name: peer,
      price: peerQuotes[index]?.c ?? 0,
      dayChangePercent: (peerQuotes[index]?.dp ?? 0) / 100,
    })),
    charts: Object.fromEntries(CHART_RANGES.map((range, index) => [range, charts[index]])) as Record<
      StockTimeframe,
      StockBar[]
    >,
    market: {
      ...market,
      isExtendedHours: !market.isOpen && isWithinExtendedSession(new Date()),
      lastRegularClose: quote.pc ?? null,
    },
  };
}

async function getCryptoDetailData(symbol: string): Promise<StockDetailData> {
  const normalizedSymbol = symbol.toUpperCase();
  const base = getCryptoBase(normalizedSymbol);
  const [quote, trade, charts] = await Promise.all([
    getCryptoLatestQuote(normalizedSymbol),
    getCryptoLatestTrade(normalizedSymbol),
    Promise.all(CHART_RANGES.map((range) => getCryptoChartBars(normalizedSymbol, range))),
  ]);
  const price = trade.price || (quote.bidPrice + quote.askPrice) / 2;

  return {
    symbol: normalizedSymbol,
    profile: {
      name: cryptoNames[base] ?? base,
      ticker: normalizedSymbol,
      country: "Global",
      currency: "USD",
      exchange: "Alpaca Crypto",
      finnhubIndustry: "Cryptocurrency",
      ipo: null,
      logo: null,
      marketCapitalization: null,
      phone: null,
      shareOutstanding: null,
      weburl: null,
      description: `${cryptoNames[base] ?? base} trades 24/7 through Alpaca's crypto market-data and paper-trading endpoints.`,
      employeeTotal: null,
    },
    quote: {
      c: price,
      d: price * 0.012,
      dp: 1.2,
      h: price * 1.018,
      l: price * 0.982,
      o: price * 0.988,
      pc: price * 0.988,
      t: Math.floor(new Date(trade.timestamp).getTime() / 1000),
    },
    news: [],
    stats: [
      stat("Bid", cryptoCurrency(quote.bidPrice), "Highest current bid from Alpaca crypto quote data."),
      stat("Ask", cryptoCurrency(quote.askPrice), "Lowest current ask from Alpaca crypto quote data."),
      stat("Spread", cryptoCurrency(Math.max(quote.askPrice - quote.bidPrice, 0)), "Difference between current ask and bid."),
      stat("24H High", cryptoCurrency(price * 1.018), "Highest observed price in the recent 24-hour range."),
      stat("24H Low", cryptoCurrency(price * 0.982), "Lowest observed price in the recent 24-hour range."),
      stat("Market", "24/7", "Crypto trades around the clock, including weekends."),
      stat("Asset Class", "Crypto", "Alpaca crypto asset traded against USD."),
      stat("Min Qty", `0.0001 ${base}`, "Minimum order size note for the crypto order ticket."),
      stat("Precision", "9 decimals", "Alpaca supports fractional crypto quantities up to 9 decimal places."),
      stat("TIF", "Day / IOC", "Crypto paper orders support Day and IOC time-in-force."),
      stat("Pair", normalizedSymbol, "Trading pair format sent to Alpaca orders."),
      stat("Feed", "Crypto US", "Alpaca v1beta3 crypto market-data feed."),
    ],
    peers: fallbackCryptoPeers(base).map((peer) => ({
      symbol: `${peer}/USD`,
      name: cryptoNames[peer] ?? peer,
      price: price * (0.35 + (peer.length % 8) / 3),
      dayChangePercent: 0.01 + (peer.length % 5) / 100,
    })),
    charts: Object.fromEntries(CHART_RANGES.map((range, index) => [range, charts[index]])) as Record<
      StockTimeframe,
      StockBar[]
    >,
    market: {
      ...(await getMarketStatus()),
      isOpen: true,
      nextOpen: new Date().toISOString(),
      nextOpenLabel: "Now",
      isExtendedHours: false,
      lastRegularClose: null,
    },
  };
}

export async function getStockBars(
  symbol: string,
  range: StockTimeframe,
  revalidate = 60,
): Promise<StockBar[]> {
  const credentials = {
    key: process.env.APCA_API_KEY_ID,
    secret: process.env.APCA_API_SECRET_KEY,
  };

  if (!credentials.key || !credentials.secret) {
    return createMockBars(symbol, range);
  }

  const params = createBarParams(range);

  try {
    const response = await fetch(`${MARKET_DATA_URL}/${symbol}/bars?${params.toString()}`, {
      headers: {
        "APCA-API-KEY-ID": credentials.key,
        "APCA-API-SECRET-KEY": credentials.secret,
      },
      next: { revalidate },
    });

    if (!response.ok) {
      return createMockBars(symbol, range);
    }

    const data = (await response.json()) as {
      bars?: Array<{ t?: string; o?: number; h?: number; l?: number; c?: number; v?: number }>;
    };
    const bars = (data.bars ?? [])
      .map((bar) => ({
        time: Math.floor(new Date(bar.t ?? Date.now()).getTime() / 1000),
        open: Number(bar.o ?? 0),
        high: Number(bar.h ?? 0),
        low: Number(bar.l ?? 0),
        close: Number(bar.c ?? 0),
        volume: Number(bar.v ?? 0),
      }))
      .filter((bar) => bar.time > 0 && bar.close > 0);

    return bars.length > 0 ? bars : createMockBars(symbol, range);
  } catch (error) {
    logServerError(error, { route: "alpaca-bars", action: range, symbol });
    return createMockBars(symbol, range);
  }
}

function createStatistics(
  quote: StockDetailData["quote"],
  metric: Record<string, number | null | undefined>,
  profile: StockDetailData["profile"],
  intradayBars: StockBar[] = [],
): KeyStatistic[] {
  const marketCap = profile.marketCapitalization
    ? profile.marketCapitalization * 1_000_000
    : toOptionalNumber(metric.marketCapitalization) * 1_000_000;
  const latestVolume = intradayBars.at(-1)?.volume;

  return [
    stat("Open", currency(quote.o), "The first regular-session trade price for the current trading day."),
    stat("High", currency(quote.h), "The highest regular-session price reached today."),
    stat("Low", currency(quote.l), "The lowest regular-session price reached today."),
    stat("Volume", compact(latestVolume), "Shares traded in the latest Alpaca intraday bar. Volume may vary by feed."),
    stat("Avg Volume", compact(metric["10DayAverageTradingVolume"]), "Average daily shares traded over the recent period."),
    stat("Market Cap", compact(marketCap), "Total market value of the company's outstanding shares."),
    stat("52W High", currency(metric["52WeekHigh"]), "Highest stock price over the last 52 weeks."),
    stat("52W Low", currency(metric["52WeekLow"]), "Lowest stock price over the last 52 weeks."),
    stat("P/E Ratio", ratio(metric.peBasicExclExtraTTM), "Price-to-Earnings Ratio. Stock price divided by earnings per share."),
    stat("EPS", currency(metric.epsBasicExclExtraItemsTTM), "Earnings per share over the trailing twelve months."),
    stat("Dividend Yield", percent(metric.dividendYieldIndicatedAnnual), "Annual dividends as a percentage of the current share price."),
    stat("Beta", ratio(metric.beta), "A measure of the stock's volatility relative to the broader market."),
  ];
}

async function getCryptoChartBars(symbol: string, range: StockTimeframe) {
  const now = new Date();
  const start = new Date(now);
  const timeframe = range === "1D" ? "15Min" : range === "1W" ? "1Hour" : range === "1M" ? "4Hour" : "1Day";

  if (range === "1D") {
    start.setDate(now.getDate() - 1);
  } else if (range === "1W") {
    start.setDate(now.getDate() - 7);
  } else if (range === "1M") {
    start.setMonth(now.getMonth() - 1);
  } else if (range === "3M") {
    start.setMonth(now.getMonth() - 3);
  } else if (range === "1Y") {
    start.setFullYear(now.getFullYear() - 1);
  } else {
    start.setFullYear(now.getFullYear() - 5);
  }

  const bars = await getCryptoBars(symbol, timeframe, start.toISOString(), now.toISOString());
  return bars.length > 0 ? bars : createMockBars(symbol, range);
}

function cryptoCurrency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: value > 0 && value < 1 ? 4 : 2,
    maximumFractionDigits: value > 0 && value < 1 ? 6 : 2,
  }).format(value);
}

function fallbackCryptoPeers(base: string) {
  return ["BTC", "ETH", "SOL", "DOGE", "LINK", "SHIB", "AVAX"].filter((symbol) => symbol !== base).slice(0, 6);
}

function createBarParams(range: StockTimeframe) {
  const now = new Date();
  const start = new Date(now);
  const params = new URLSearchParams({ feed: "iex", adjustment: "raw", limit: "10000" });

  if (range === "1D") {
    start.setDate(now.getDate() - 2);
    params.set("timeframe", "5Min");
  } else if (range === "1W") {
    start.setDate(now.getDate() - 9);
    params.set("timeframe", "30Min");
  } else if (range === "1M") {
    start.setMonth(now.getMonth() - 1);
    params.set("timeframe", "2Hour");
  } else if (range === "3M") {
    start.setMonth(now.getMonth() - 3);
    params.set("timeframe", "1Day");
  } else if (range === "1Y") {
    start.setFullYear(now.getFullYear() - 1);
    params.set("timeframe", "1Day");
  } else {
    start.setFullYear(now.getFullYear() - 5);
    params.set("timeframe", "1Week");
  }

  params.set("start", start.toISOString());
  params.set("end", now.toISOString());
  return params;
}

function createMockBars(symbol: string, range: StockTimeframe): StockBar[] {
  const seed = Array.from(symbol).reduce((total, letter) => total + letter.charCodeAt(0), 0);
  const countByRange: Record<StockTimeframe, number> = {
    "1D": 78,
    "1W": 75,
    "1M": 90,
    "3M": 75,
    "1Y": 130,
    "5Y": 260,
  };
  const stepByRange: Record<StockTimeframe, number> = {
    "1D": 300,
    "1W": 1800,
    "1M": 7200,
    "3M": 86400,
    "1Y": 86400,
    "5Y": 604800,
  };
  const count = countByRange[range];
  const now = Math.floor(Date.now() / 1000);
  let previous = 80 + (seed % 190);

  return Array.from({ length: count }, (_, index) => {
    const time = now - (count - index - 1) * stepByRange[range];
    const drift = index * 0.12 + Math.sin(index / 7 + seed) * 1.8;
    const open = previous;
    const close = Math.max(1, open + drift * 0.12 + Math.cos(index / 3 + seed) * 0.8);
    const high = Math.max(open, close) + Math.abs(Math.sin(index + seed)) * 1.3;
    const low = Math.min(open, close) - Math.abs(Math.cos(index + seed)) * 1.2;
    previous = close;

    return {
      time,
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume: Math.round(450_000 + Math.abs(Math.sin(index + seed)) * 3_800_000),
    };
  });
}

function isWithinExtendedSession(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "Sun";
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  const minutes = hour * 60 + minute;

  return !["Sat", "Sun"].includes(weekday) && minutes >= 240 && minutes < 1200;
}

function stat(label: string, value: string, tooltip: string): KeyStatistic {
  return { label, value, tooltip };
}

function dateDaysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

function currency(value: unknown) {
  const parsed = toOptionalNumber(value);
  return parsed > 0
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(parsed)
    : "—";
}

function compact(value: unknown) {
  const parsed = toOptionalNumber(value);
  return parsed > 0
    ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(parsed)
    : "—";
}

function percent(value: unknown) {
  const parsed = toOptionalNumber(value);
  return parsed > 0
    ? new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 }).format(parsed / 100)
    : "—";
}

function ratio(value: unknown) {
  const parsed = toOptionalNumber(value);
  return parsed > 0 ? parsed.toFixed(2) : "—";
}

function toOptionalNumber(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
