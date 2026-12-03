"use client";

import {
  SubscriberRegistry,
  type RealtimeCallback,
  type RealtimeStatus,
  type RealtimeTick,
} from "./subscriber-registry";

type StatusCallback = (status: RealtimeStatus) => void;

/**
 * Tracks which symbols the page is watching and the latest price seen for each.
 *
 * This used to open a WebSocket to Alpaca straight from the browser. Alpaca's
 * stream only accepts an API key and secret, so that design needed the key
 * pair in a `NEXT_PUBLIC_` variable, which ships it to every visitor. The
 * socket is gone: prices now come from `/api/market/prices`, where the keys
 * stay on the server, and the hooks poll it every few seconds. The status is
 * therefore always "delayed", which is what the price badges show.
 *
 * A true streaming feed needs a server-side relay that holds the keys; until
 * one exists, do not reintroduce a browser-held Alpaca credential.
 */
class PriceFeedManager {
  private readonly registry = new SubscriberRegistry();
  private readonly latest = new Map<string, RealtimeTick>();
  private readonly statusCallbacks = new Set<StatusCallback>();
  private readonly status: RealtimeStatus = "delayed";

  getStatus() {
    return this.status;
  }

  getLatest(symbol: string) {
    return this.latest.get(symbol.toUpperCase());
  }

  addStatusListener(callback: StatusCallback) {
    this.statusCallbacks.add(callback);
    callback(this.status);

    return () => {
      this.statusCallbacks.delete(callback);
    };
  }

  subscribe(symbol: string, callback: RealtimeCallback) {
    const normalized = symbol.toUpperCase();
    const existing = this.latest.get(normalized);

    if (existing && typeof window !== "undefined") {
      window.setTimeout(() => callback(existing), 0);
    }

    const subscription = this.registry.subscribe(normalized, callback);

    return () => {
      subscription.unsubscribe();
    };
  }
}

let manager: PriceFeedManager | null = null;
let cryptoManager: PriceFeedManager | null = null;

export function getAlpacaWsManager() {
  if (!manager) {
    manager = new PriceFeedManager();
  }

  return manager;
}

export function getAlpacaCryptoWsManager() {
  if (!cryptoManager) {
    cryptoManager = new PriceFeedManager();
  }

  return cryptoManager;
}
