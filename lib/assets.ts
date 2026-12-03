export type AssetClass = "stocks" | "crypto" | "all";

export type SearchAsset = {
  symbol: string;
  routeSymbol: string;
  name: string;
  assetClass: "stocks" | "crypto";
};

export const cryptoNames: Record<string, string> = {
  BTC: "Bitcoin",
  ETH: "Ethereum",
  LTC: "Litecoin",
  BCH: "Bitcoin Cash",
  AVAX: "Avalanche",
  SHIB: "Shiba Inu",
  LINK: "Chainlink",
  UNI: "Uniswap",
  AAVE: "Aave",
  DOGE: "Dogecoin",
  DOT: "Polkadot",
  MATIC: "Polygon",
  SOL: "Solana",
  USDT: "Tether",
  USDC: "USD Coin",
  YFI: "yearn.finance",
  GRT: "The Graph",
};

export const fallbackCryptoAssets: SearchAsset[] = Object.entries(cryptoNames).map(([base, name]) => ({
  symbol: `${base}/USD`,
  routeSymbol: `${base}-USD`,
  name,
  assetClass: "crypto",
}));

export const stockSearchAssets: SearchAsset[] = [
  ["AAPL", "Apple"],
  ["MSFT", "Microsoft"],
  ["NVDA", "NVIDIA"],
  ["TSLA", "Tesla"],
  ["AMZN", "Amazon"],
  ["META", "Meta Platforms"],
  ["GOOGL", "Alphabet"],
  ["AMD", "Advanced Micro Devices"],
  ["NFLX", "Netflix"],
  ["SHOP", "Shopify"],
  ["PLTR", "Palantir"],
  ["COIN", "Coinbase"],
].map(([symbol, name]) => ({
  symbol,
  routeSymbol: symbol,
  name,
  assetClass: "stocks" as const,
}));

export function parseAssetClass(value: string | null | undefined): AssetClass {
  return value === "crypto" || value === "stocks" || value === "all" ? value : "stocks";
}

export function toRouteSymbol(symbol: string) {
  return symbol.trim().toUpperCase().replace("/", "-");
}

export function fromRouteSymbol(symbol: string) {
  const normalized = decodeURIComponent(symbol).trim().toUpperCase();

  if (/^[A-Z0-9]+-USD$/.test(normalized)) {
    return normalized.replace("-", "/");
  }

  return normalized;
}

export function isCryptoSymbol(symbol: string) {
  const normalized = fromRouteSymbol(symbol);
  const base = normalized.split("/")[0];

  return normalized.includes("/") || Boolean(cryptoNames[base]);
}

export function getCryptoBase(symbol: string) {
  return fromRouteSymbol(symbol).split("/")[0];
}

export function getFriendlyAssetName(symbol: string) {
  if (!isCryptoSymbol(symbol)) {
    return fromRouteSymbol(symbol);
  }

  return cryptoNames[getCryptoBase(symbol)] ?? getCryptoBase(symbol);
}

export function formatAssetPrice(value: number, assetClass: "stocks" | "crypto" | "options") {
  const maximumFractionDigits = assetClass === "crypto" && value < 1 ? 6 : 2;
  const minimumFractionDigits = assetClass === "crypto" && value > 0 && value < 1 ? 4 : 2;

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(value);
}
