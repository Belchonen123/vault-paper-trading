import "server-only";

import { alpacaTradingFetch, toNumber } from "@/lib/alpaca/client";
import { parseOptionSymbol } from "@/lib/alpaca/options";
import type { AlpacaPositionResponse, Position } from "@/lib/alpaca/types";

let cachedPositions: Position[] = [];

/** Fetches all open paper account positions. */
export async function getPositions(): Promise<Position[]> {
  const positions = await alpacaTradingFetch<AlpacaPositionResponse[]>("/v2/positions");
  cachedPositions = positions.map(normalizePosition);

  return cachedPositions;
}

/** Fetches one open paper account position by symbol. */
export async function getPosition(symbol: string): Promise<Position> {
  const position = await alpacaTradingFetch<AlpacaPositionResponse>(
    `/v2/positions/${encodeURIComponent(symbol.toUpperCase())}`,
  );

  return normalizePosition(position);
}

/** Returns the most recently fetched positions for cached fallback UI. */
export function getCachedPositions() {
  return cachedPositions;
}

function normalizePosition(position: AlpacaPositionResponse): Position {
  const qty = toNumber(position.qty);
  const currentPrice = toNumber(position.current_price);
  const lastDayPrice = toNumber(position.lastday_price);
  const dayChange = currentPrice - lastDayPrice;
  const option = parseOptionSymbol(String(position.symbol ?? ""));
  const assetClass =
    option || String(position.asset_class ?? "").toLowerCase().includes("option")
      ? "options"
      : String(position.asset_class ?? "").toLowerCase() === "crypto" || String(position.symbol ?? "").includes("/")
        ? "crypto"
        : "stocks";
  const multiplier = assetClass === "options" ? 100 : 1;
  const todayPl = dayChange * qty * multiplier;
  const todayPlPercent = lastDayPrice > 0 ? dayChange / lastDayPrice : 0;

  return {
    symbol: String(position.symbol ?? ""),
    assetClass,
    option: option ?? undefined,
    qty,
    avgEntryPrice: toNumber(position.avg_entry_price),
    currentPrice,
    marketValue: toNumber(position.market_value),
    todayPl,
    todayPlPercent,
    totalPl: toNumber(position.unrealized_pl),
    totalPlPercent: toNumber(position.unrealized_plpc),
    dayChange,
  };
}
