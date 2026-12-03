"use client";

import { useEffect, useState } from "react";

import { fromRouteSymbol, isCryptoSymbol } from "@/lib/assets";

import {
  useCryptoRealtimeManager,
  useCryptoRealtimeStatus,
  useRealtimeManager,
  useRealtimeStatus,
} from "./realtime-context";
import type { RealtimeStatus } from "./subscriber-registry";

export function useRealtimePrice(symbol: string): {
  price: number | null;
  bid: number | null;
  ask: number | null;
  lastUpdate: string | null;
  status: RealtimeStatus;
} {
  const normalized = fromRouteSymbol(symbol);
  const manager = useRealtimeManager();
  const cryptoManager = useCryptoRealtimeManager();
  const status = useRealtimeStatus();
  const cryptoStatus = useCryptoRealtimeStatus();
  const assetStatus = isCryptoSymbol(normalized) ? cryptoStatus : status;
  const [state, setState] = useState({
    price: null as number | null,
    bid: null as number | null,
    ask: null as number | null,
    lastUpdate: null as string | null,
  });

  useEffect(() => {
    let mounted = true;
    const unsubscribe = (isCryptoSymbol(normalized) ? cryptoManager : manager).subscribe(normalized, (tick) => {
      if (!mounted) {
        return;
      }

      setState((current) => ({
        price: tick.price ?? current.price,
        bid: tick.bid ?? current.bid,
        ask: tick.ask ?? current.ask,
        lastUpdate: tick.lastUpdate,
      }));
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [cryptoManager, manager, normalized]);

  useEffect(() => {
    if (assetStatus !== "delayed" && assetStatus !== "offline") {
      return;
    }

    let mounted = true;

    async function fetchFallback() {
      if (document.visibilityState !== "visible") {
        return;
      }

      const params = new URLSearchParams({ symbols: normalized });
      const response = await fetch(`/api/market/prices?${params.toString()}`, { cache: "no-store" });

      if (!response.ok || !mounted) {
        return;
      }

      const data = (await response.json()) as { prices: Array<{ price: number; updatedAt: string }> };
      const first = data.prices[0];

      if (first) {
        setState((current) => ({
          ...current,
          price: first.price,
          lastUpdate: first.updatedAt,
        }));
      }
    }

    void fetchFallback();
    const interval = window.setInterval(fetchFallback, 5000);

    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, [assetStatus, normalized]);

  return { ...state, status: assetStatus };
}
