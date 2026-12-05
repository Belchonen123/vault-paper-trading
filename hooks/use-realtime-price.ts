"use client";

import { useEffect, useMemo, useState } from "react";

import { throttledRequest } from "@/lib/rate-limit";
import { fromRouteSymbol, isCryptoSymbol } from "@/lib/assets";
import {
  useCryptoRealtimeManager,
  useCryptoRealtimeStatus,
  useRealtimeManager,
  useRealtimeStatus,
} from "@/lib/realtime/realtime-context";
import type { RealtimeStatus } from "@/lib/realtime/subscriber-registry";

export type RealtimePrice = {
  symbol: string;
  price: number;
  dayChangePercent: number | null;
  sparkline: number[];
  updatedAt: string;
  label: "Live" | "Last close" | "24/7" | "Simulated";
  assetClass: "stocks" | "crypto";
};

export function useRealtimePrice(symbols: string[]) {
  const manager = useRealtimeManager();
  const cryptoManager = useCryptoRealtimeManager();
  const realtimeStatus = useRealtimeStatus();
  const cryptoRealtimeStatus = useCryptoRealtimeStatus();
  const symbolKey = symbols.map((symbol) => fromRouteSymbol(symbol)).sort().join("|");
  const normalizedSymbols = useMemo(
    () => Array.from(new Set(symbolKey.split("|").filter(Boolean))),
    [symbolKey],
  );
  const [prices, setPrices] = useState<Record<string, RealtimePrice>>({});
  const [isLoading, setIsLoading] = useState(normalizedSymbols.length > 0);
  const [restStatus, setRestStatus] = useState<"live" | "rate_limited" | "delayed">("live");

  useEffect(() => {
    if (normalizedSymbols.length === 0) {
      return;
    }

    const unsubscribes = normalizedSymbols
      .map((symbol) =>
        (isCryptoSymbol(symbol) ? cryptoManager : manager).subscribe(symbol, (tick) => {
          setPrices((current) => {
            const existing = current[symbol];
            const nextPrice = tick.price;
            const assetClass = isCryptoSymbol(symbol) ? "crypto" : "stocks";

            if (typeof nextPrice !== "number") {
              return current;
            }

            const sparkline = existing?.label !== "Simulated" && existing?.sparkline?.length
              ? [...existing.sparkline.slice(-17), nextPrice]
              : [nextPrice];

            return {
              ...current,
              [symbol]: {
                symbol,
                price: nextPrice,
                dayChangePercent: existing?.label === "Simulated" ? null : existing?.dayChangePercent ?? null,
                sparkline,
                updatedAt: tick.lastUpdate,
                label: assetClass === "crypto" ? "24/7" : "Live",
                assetClass,
              },
            };
          });
          setIsLoading(false);
        }),
      );

    return () => {
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [cryptoManager, manager, normalizedSymbols]);

  useEffect(() => {
    if (normalizedSymbols.length === 0) {
      setPrices({});
      setIsLoading(false);
      setRestStatus("live");
      return;
    }

    let isMounted = true;
    let failures = 0;

    async function fetchPrices() {
      if (document.visibilityState !== "visible") {
        return;
      }

      setIsLoading(true);
      try {
        const params = new URLSearchParams({ symbols: normalizedSymbols.join(",") });
        const simulate = new URLSearchParams(window.location.search).get("simulate");

        if (simulate) {
          params.set("simulate", simulate);
        }

        const response = await throttledRequest(() =>
          fetch(`/api/market/prices?${params.toString()}`, {
            cache: "no-store",
          }),
        );

        if (!response.ok) {
          failures += 1;
          setRestStatus(response.status === 429 ? "rate_limited" : failures >= 3 ? "delayed" : "live");
          return;
        }

        const data = (await response.json()) as { prices: RealtimePrice[] };

        if (!isMounted) {
          return;
        }

        setPrices((current) => ({
          ...current,
          ...Object.fromEntries(
            data.prices.map((price) => [fromRouteSymbol(price.symbol), price]),
          ),
        }));
        failures = 0;
        setRestStatus("live");
      } catch (error) {
        failures += 1;
        setRestStatus(error instanceof Error && error.message.includes("429") ? "rate_limited" : failures >= 3 ? "delayed" : "live");
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void fetchPrices();
    const interval = window.setInterval(
      fetchPrices,
      shouldPollFast(normalizedSymbols, realtimeStatus, cryptoRealtimeStatus) ? 5000 : 60000,
    );

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, [cryptoRealtimeStatus, normalizedSymbols, realtimeStatus]);

  return { prices, isLoading, status: getPublicStatus(normalizedSymbols, realtimeStatus, cryptoRealtimeStatus, restStatus) };
}

function shouldPollFast(symbols: string[], realtimeStatus: RealtimeStatus, cryptoRealtimeStatus: RealtimeStatus) {
  const hasCrypto = symbols.some((symbol) => isCryptoSymbol(symbol));
  const hasStocks = symbols.some((symbol) => !isCryptoSymbol(symbol));

  return (
    (hasStocks && (realtimeStatus === "delayed" || realtimeStatus === "offline")) ||
    (hasCrypto && (cryptoRealtimeStatus === "delayed" || cryptoRealtimeStatus === "offline"))
  );
}

function getPublicStatus(
  symbols: string[],
  realtimeStatus: RealtimeStatus,
  cryptoRealtimeStatus: RealtimeStatus,
  restStatus: "live" | "rate_limited" | "delayed",
) {
  if (restStatus === "rate_limited") {
    return restStatus;
  }

  const relevantStatus = symbols.every((symbol) => isCryptoSymbol(symbol))
    ? cryptoRealtimeStatus
    : realtimeStatus;

  if (relevantStatus === "delayed" || relevantStatus === "offline") {
    return "delayed";
  }

  return relevantStatus === "live" ? "live" : restStatus;
}
