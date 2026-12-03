"use client";

export type RealtimeStatus = "connecting" | "live" | "reconnecting" | "delayed" | "offline";

export type RealtimeTick = {
  symbol: string;
  price?: number;
  bid?: number;
  ask?: number;
  lastUpdate: string;
};

export type RealtimeCallback = (tick: RealtimeTick) => void;

export class SubscriberRegistry {
  private readonly callbacks = new Map<string, Set<RealtimeCallback>>();
  private readonly counts = new Map<string, number>();

  subscribe(symbol: string, callback: RealtimeCallback) {
    const normalized = symbol.toUpperCase();
    const callbacks = this.callbacks.get(normalized) ?? new Set<RealtimeCallback>();
    const previousCount = this.counts.get(normalized) ?? 0;

    callbacks.add(callback);
    this.callbacks.set(normalized, callbacks);
    this.counts.set(normalized, previousCount + 1);

    return {
      firstSubscriber: previousCount === 0,
      unsubscribe: () => this.unsubscribe(normalized, callback),
    };
  }

  emit(symbol: string, tick: RealtimeTick) {
    const callbacks = this.callbacks.get(symbol.toUpperCase());

    if (!callbacks) {
      return;
    }

    callbacks.forEach((callback) => callback(tick));
  }

  getSymbols() {
    return Array.from(this.counts.entries())
      .filter(([, count]) => count > 0)
      .map(([symbol]) => symbol);
  }

  has(symbol: string) {
    return (this.counts.get(symbol.toUpperCase()) ?? 0) > 0;
  }

  private unsubscribe(symbol: string, callback: RealtimeCallback) {
    const callbacks = this.callbacks.get(symbol);
    const previousCount = this.counts.get(symbol) ?? 0;

    callbacks?.delete(callback);

    if (callbacks && callbacks.size === 0) {
      this.callbacks.delete(symbol);
    }

    if (previousCount <= 1) {
      this.counts.delete(symbol);
      return true;
    }

    this.counts.set(symbol, previousCount - 1);
    return false;
  }
}
