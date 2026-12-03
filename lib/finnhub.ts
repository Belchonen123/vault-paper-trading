import { logServerError } from "@/lib/logger";

const FINNHUB_BASE_URL = "https://finnhub.io/api/v1";

export type FinnhubNewsArticle = {
  id: number;
  headline: string;
  source: string;
  url: string;
  image: string | null;
  datetime: number;
  summary: string;
};

export type FinnhubCompanyProfile = {
  name: string;
  ticker: string;
  country: string | null;
  currency: string | null;
  exchange: string | null;
  finnhubIndustry: string | null;
  ipo: string | null;
  logo: string | null;
  marketCapitalization: number | null;
  phone: string | null;
  shareOutstanding: number | null;
  weburl: string | null;
  description: string | null;
  employeeTotal: number | null;
};

export type FinnhubQuote = {
  c: number | null;
  d: number | null;
  dp: number | null;
  h: number | null;
  l: number | null;
  o: number | null;
  pc: number | null;
  t: number | null;
};

export type FinnhubMetrics = {
  metric: Record<string, number | null | undefined>;
};

export async function getCompanyNews(symbol: string, from: string, to: string) {
  return finnhubFetch<FinnhubNewsArticle[]>(
    `/company-news?symbol=${encodeURIComponent(symbol)}&from=${from}&to=${to}`,
    900,
    createFallbackNews(symbol),
  );
}

export async function getCompanyProfile(symbol: string) {
  const profile = await finnhubFetch<Partial<FinnhubCompanyProfile>>(
    `/stock/profile2?symbol=${encodeURIComponent(symbol)}`,
    300,
    {},
  );

  return normalizeProfile(symbol, profile);
}

export async function getQuote(symbol: string, revalidate: number) {
  return finnhubFetch<FinnhubQuote>(
    `/quote?symbol=${encodeURIComponent(symbol)}`,
    revalidate,
    createFallbackQuote(symbol),
  );
}

export async function getStockMetrics(symbol: string, revalidate: number) {
  return finnhubFetch<FinnhubMetrics>(
    `/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all`,
    revalidate,
    { metric: {} },
  );
}

export async function getStockPeers(symbol: string) {
  return finnhubFetch<string[]>(
    `/stock/peers?symbol=${encodeURIComponent(symbol)}`,
    300,
    createFallbackPeers(symbol),
  );
}

async function finnhubFetch<T>(path: string, revalidate: number, fallback: T): Promise<T> {
  const token = process.env.FINNHUB_API_KEY;

  if (!token) {
    return fallback;
  }

  try {
    const separator = path.includes("?") ? "&" : "?";
    const response = await fetch(`${FINNHUB_BASE_URL}${path}${separator}token=${token}`, {
      next: { revalidate },
    });

    if (!response.ok) {
      return fallback;
    }

    return (await response.json()) as T;
  } catch (error) {
    logServerError(error, { route: "finnhub", action: path.split("?")[0] });
    return fallback;
  }
}

function normalizeProfile(
  symbol: string,
  profile: Partial<FinnhubCompanyProfile>,
): FinnhubCompanyProfile {
  const name = profile.name || symbol;
  const industry = profile.finnhubIndustry ?? null;

  return {
    name,
    ticker: profile.ticker || symbol,
    country: profile.country ?? null,
    currency: profile.currency ?? null,
    exchange: profile.exchange ?? null,
    finnhubIndustry: industry,
    ipo: profile.ipo ?? null,
    logo: profile.logo ?? null,
    marketCapitalization: toNullableNumber(profile.marketCapitalization),
    phone: profile.phone ?? null,
    shareOutstanding: toNullableNumber(profile.shareOutstanding),
    weburl: profile.weburl ?? null,
    description:
      profile.description ??
      (industry
        ? `${name} is listed by Finnhub in the ${industry} industry.`
        : null),
    employeeTotal: toNullableNumber(profile.employeeTotal),
  };
}

function createFallbackQuote(symbol: string): FinnhubQuote {
  const seed = symbolSeed(symbol);
  const current = Number((70 + (seed % 220) + Math.sin(seed) * 8).toFixed(2));
  const previousClose = Number((current / (1 + (((seed % 13) - 6) / 100))).toFixed(2));

  return {
    c: current,
    d: Number((current - previousClose).toFixed(2)),
    dp: previousClose > 0 ? Number((((current - previousClose) / previousClose) * 100).toFixed(2)) : 0,
    h: Number((current * 1.014).toFixed(2)),
    l: Number((current * 0.987).toFixed(2)),
    o: Number((previousClose * 1.002).toFixed(2)),
    pc: previousClose,
    t: Math.floor(Date.now() / 1000),
  };
}

function createFallbackPeers(symbol: string) {
  const peersBySymbol: Record<string, string[]> = {
    AAPL: ["MSFT", "GOOGL", "AMZN", "META", "NVDA", "TSLA"],
    MSFT: ["AAPL", "GOOGL", "AMZN", "ORCL", "CRM", "ADBE"],
    GOOGL: ["META", "MSFT", "AMZN", "NFLX", "AAPL", "SNAP"],
  };

  return peersBySymbol[symbol.toUpperCase()] ?? ["AAPL", "MSFT", "GOOGL", "AMZN", "NVDA", "META"];
}

function createFallbackNews(symbol: string): FinnhubNewsArticle[] {
  const now = Math.floor(Date.now() / 1000);
  const topics = [
    "Market watchers weigh the next move",
    "Analysts focus on earnings momentum",
    "Investors track volume and price action",
    "Trading desk notes changing sentiment",
    "Sector peers move as macro data lands",
  ];

  return topics.map((headline, index) => ({
    id: symbolSeed(symbol) * 100 + index,
    headline: `${symbol.toUpperCase()}: ${headline}`,
    source: "Vault Market Desk",
    url: `https://finnhub.io/symbol/${encodeURIComponent(symbol.toUpperCase())}`,
    image: null,
    datetime: now - index * 3600 * 8,
    summary: `Recent market context for ${symbol.toUpperCase()}. Add FINNHUB_API_KEY for live company news.`,
  }));
}

function symbolSeed(symbol: string) {
  return Array.from(symbol).reduce((total, letter) => total + letter.charCodeAt(0), 0);
}

function toNullableNumber(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
