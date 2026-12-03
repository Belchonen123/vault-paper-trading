"use client";

import {
  SubscriberRegistry,
  type RealtimeCallback,
  type RealtimeStatus,
  type RealtimeTick,
} from "./subscriber-registry";

const STOCK_WS_URL = "wss://stream.data.alpaca.markets/v2/iex";
const CRYPTO_WS_URL = "wss://stream.data.alpaca.markets/v1beta3/crypto/us";
const MAX_UI_FREQUENCY_MS = 250;
const HEARTBEAT_TIMEOUT_MS = 60_000;
const MAX_BACKOFF_MS = 30_000;
const FAILURE_LIMIT = 3;

type StatusCallback = (status: RealtimeStatus) => void;

type AlpacaStreamMessage =
  | { T: "success"; msg: string }
  | { T: "error"; code?: number; msg?: string }
  | { T: "subscription"; trades?: string[]; quotes?: string[] }
  | { T: "t"; S: string; p: number; t?: string }
  | { T: "q"; S: string; bp?: number; ap?: number; t?: string };

class AlpacaWsManager {
  private readonly registry = new SubscriberRegistry();
  private readonly latest = new Map<string, RealtimeTick>();
  private readonly pending = new Map<string, RealtimeTick>();
  private readonly lastEmitAt = new Map<string, number>();
  private readonly flushTimers = new Map<string, number>();
  private readonly statusCallbacks = new Set<StatusCallback>();
  private socket: WebSocket | null = null;
  private status: RealtimeStatus = "offline";
  private authenticated = false;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private reconnectAttempts = 0;
  private consecutiveFailures = 0;
  private manuallyClosed = false;

  constructor(private readonly wsUrl: string) {
    if (typeof window !== "undefined") {
      const { key, secret } = this.getCredentials();

      if (!key || !secret) {
        this.status = "delayed";
      }

      window.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
          this.closeSocket("offline");
          return;
        }

        if (this.registry.getSymbols().length > 0 && this.status !== "delayed") {
          this.connect();
        }
      });
    }
  }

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
    if (existing) {
      window.setTimeout(() => callback(existing), 0);
    }

    const subscription = this.registry.subscribe(normalized, callback);

    if (subscription.firstSubscriber) {
      this.connect();
      this.sendSubscription("subscribe", [normalized]);
    }

    return () => {
      const wasLastSubscriber = subscription.unsubscribe();
      if (wasLastSubscriber) {
        this.sendSubscription("unsubscribe", [normalized]);
      }

      if (this.registry.getSymbols().length === 0) {
        this.closeSocket("offline");
      }
    };
  }

  private getCredentials() {
    return {
      key: process.env.NEXT_PUBLIC_ALPACA_WS_KEY,
      secret: process.env.NEXT_PUBLIC_ALPACA_WS_SECRET,
    };
  }

  private connect() {
    if (typeof window === "undefined" || document.visibilityState !== "visible") {
      return;
    }

    const { key, secret } = this.getCredentials();

    if (!key || !secret) {
      this.setStatus("delayed");
      return;
    }

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.CONNECTING || this.socket.readyState === WebSocket.OPEN)
    ) {
      return;
    }

    this.clearReconnect();
    this.manuallyClosed = false;
    this.authenticated = false;
    this.setStatus(this.reconnectAttempts > 0 ? "reconnecting" : "connecting");

    try {
      this.socket = new WebSocket(this.wsUrl);
    } catch {
      this.handleFailure();
      return;
    }

    this.socket.addEventListener("open", () => {
      this.socket?.send(JSON.stringify({ action: "auth", key, secret }));
      this.resetHeartbeat();
    });
    this.socket.addEventListener("message", (event) => this.handleMessage(event));
    this.socket.addEventListener("close", () => {
      this.authenticated = false;
      this.clearHeartbeat();

      if (!this.manuallyClosed && this.registry.getSymbols().length > 0) {
        this.handleFailure();
      }
    });
    this.socket.addEventListener("error", () => {
      this.authenticated = false;
    });
  }

  private handleMessage(event: MessageEvent) {
    this.resetHeartbeat();

    let payload: AlpacaStreamMessage | AlpacaStreamMessage[];

    try {
      payload = JSON.parse(String(event.data)) as AlpacaStreamMessage | AlpacaStreamMessage[];
    } catch {
      return;
    }

    const messages = Array.isArray(payload) ? payload : [payload];

    messages.forEach((message) => {
      if (message.T === "success" && message.msg === "authenticated") {
        this.authenticated = true;
        this.consecutiveFailures = 0;
        this.reconnectAttempts = 0;
        this.setStatus("live");
        this.sendSubscription("subscribe", this.registry.getSymbols());
        return;
      }

      if (message.T === "error") {
        this.handleFailure();
        return;
      }

      if (message.T === "t") {
        this.queueTick(message.S, {
          symbol: message.S,
          price: message.p,
          lastUpdate: message.t ?? new Date().toISOString(),
        });
        return;
      }

      if (message.T === "q") {
        this.queueTick(message.S, {
          symbol: message.S,
          bid: message.bp,
          ask: message.ap,
          lastUpdate: message.t ?? new Date().toISOString(),
        });
      }
    });
  }

  private queueTick(symbol: string, tick: RealtimeTick) {
    const normalized = symbol.toUpperCase();
    const previous = this.pending.get(normalized) ?? this.latest.get(normalized);
    const merged = {
      ...previous,
      ...tick,
      symbol: normalized,
      lastUpdate: tick.lastUpdate,
    };

    this.pending.set(normalized, merged);

    const now = Date.now();
    const lastEmit = this.lastEmitAt.get(normalized) ?? 0;
    const elapsed = now - lastEmit;

    if (elapsed >= MAX_UI_FREQUENCY_MS) {
      this.flush(normalized);
      return;
    }

    if (!this.flushTimers.has(normalized)) {
      const timer = window.setTimeout(() => {
        this.flushTimers.delete(normalized);
        this.flush(normalized);
      }, MAX_UI_FREQUENCY_MS - elapsed);
      this.flushTimers.set(normalized, timer);
    }
  }

  private flush(symbol: string) {
    const tick = this.pending.get(symbol);

    if (!tick) {
      return;
    }

    this.pending.delete(symbol);
    this.latest.set(symbol, tick);
    this.lastEmitAt.set(symbol, Date.now());
    this.registry.emit(symbol, tick);
  }

  private sendSubscription(action: "subscribe" | "unsubscribe", symbols: string[]) {
    if (!this.authenticated || !this.socket || this.socket.readyState !== WebSocket.OPEN || symbols.length === 0) {
      return;
    }

    this.socket.send(JSON.stringify({ action, trades: symbols, quotes: symbols }));
  }

  private handleFailure() {
    this.consecutiveFailures += 1;

    if (this.consecutiveFailures >= FAILURE_LIMIT) {
      this.closeSocket("delayed");
      return;
    }

    this.scheduleReconnect();
  }

  private scheduleReconnect() {
    this.closeSocket("reconnecting");

    if (this.reconnectTimer !== null) {
      return;
    }

    const delay = Math.min(2 ** this.reconnectAttempts * 1000, MAX_BACKOFF_MS);
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private resetHeartbeat() {
    this.clearHeartbeat();
    this.heartbeatTimer = window.setTimeout(() => {
      this.handleFailure();
    }, HEARTBEAT_TIMEOUT_MS);
  }

  private clearHeartbeat() {
    if (this.heartbeatTimer !== null) {
      window.clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearReconnect() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocket(nextStatus: RealtimeStatus) {
    this.manuallyClosed = true;
    this.clearHeartbeat();

    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }

    this.authenticated = false;
    this.setStatus(nextStatus);
  }

  private setStatus(status: RealtimeStatus) {
    if (this.status === status) {
      return;
    }

    this.status = status;
    this.statusCallbacks.forEach((callback) => callback(status));
  }
}

let manager: AlpacaWsManager | null = null;
let cryptoManager: AlpacaWsManager | null = null;

export function getAlpacaWsManager() {
  if (!manager) {
    manager = new AlpacaWsManager(STOCK_WS_URL);
  }

  return manager;
}

export function getAlpacaCryptoWsManager() {
  if (!cryptoManager) {
    cryptoManager = new AlpacaWsManager(CRYPTO_WS_URL);
  }

  return cryptoManager;
}
