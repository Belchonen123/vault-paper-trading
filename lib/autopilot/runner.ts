import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

import { ConvexHttpClient } from "convex/browser";

import { api } from "@/convex/_generated/api";
import { getBars } from "@/lib/alpaca/market";
import { placeOrder } from "@/lib/alpaca/orders";
import type { NormalizedBar } from "@/lib/alpaca/types";
import {
  BARS_NEEDED,
  DEFAULT_GUARDRAILS,
  DEFAULT_METHODS,
  type AutopilotMethod,
  isoDate,
  leaderboard,
  stepMethod,
} from "@/lib/autopilot/engine";
import type { StrategyType } from "@/lib/backtest/types";
import { logServerError } from "@/lib/logger";

export type AutopilotMode = "simulate" | "paper";

export type AutopilotView = {
  configured: boolean;
  canChangeSettings: boolean;
  paperOrdersAllowed: boolean;
  settings: {
    enabled: boolean;
    mode: AutopilotMode;
    maxOrderNotional: number;
    startedAt: number | null;
    lastRunAt: number | null;
    lastRunDate: string | null;
    lastRunSummary: string | null;
  };
  methods: Array<{
    methodId: string;
    label: string;
    symbol: string;
    active: boolean;
    lastNote: string | null;
  }>;
  leaderboard: ReturnType<typeof leaderboard>;
  trades: Array<{
    methodId: string;
    label: string;
    date: string;
    side: "buy" | "sell";
    symbol: string;
    qty: number;
    price: number;
    notional: number;
    reason: string;
    mode: AutopilotMode;
    status: string;
  }>;
};

function convex() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  return url ? new ConvexHttpClient(url) : null;
}

function serverSecret() {
  return process.env.AUTOPILOT_SERVER_SECRET ?? "";
}

/** Paper orders reach Alpaca only when the host opts in, on top of the page setting. */
export function paperOrdersAllowed() {
  return process.env.AUTOPILOT_PAPER_ORDERS === "true";
}

/** Compares a typed operator code with AUTOPILOT_OPERATOR_CODE without leaking timing. */
export function isOperator(code: unknown) {
  return matches(code, process.env.AUTOPILOT_OPERATOR_CODE);
}

export function isScheduler(secret: unknown) {
  return matches(secret, process.env.AUTOPILOT_SERVER_SECRET);
}

function matches(given: unknown, expected: string | undefined) {
  if (!expected || typeof given !== "string" || !given) return false;
  const left = createHash("sha256").update(given).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export async function getAutopilotView(): Promise<AutopilotView> {
  const client = convex();
  const configured = Boolean(client && serverSecret());
  const empty: AutopilotView = {
    configured,
    canChangeSettings: Boolean(configured && process.env.AUTOPILOT_OPERATOR_CODE),
    paperOrdersAllowed: paperOrdersAllowed(),
    settings: {
      enabled: false,
      mode: "simulate",
      maxOrderNotional: DEFAULT_GUARDRAILS.maxOrderNotional,
      startedAt: null,
      lastRunAt: null,
      lastRunDate: null,
      lastRunSummary: null,
    },
    methods: DEFAULT_METHODS.map((method) => ({
      methodId: method.methodId,
      label: method.label,
      symbol: method.symbol,
      active: true,
      lastNote: null,
    })),
    leaderboard: [],
    trades: [],
  };

  if (!client) return empty;

  let state;
  try {
    state = await client.query(api.autopilot.getState, {});
  } catch (error) {
    // Most often: the Convex functions for autopilot have not been pushed yet.
    logServerError(error, { route: "autopilot", action: "getState" });
    return { ...empty, configured: false, canChangeSettings: false };
  }
  const labels = new Map(state.methods.map((method) => [method.methodId, method.label]));

  return {
    ...empty,
    settings: state.settings
      ? {
          enabled: state.settings.enabled,
          mode: state.settings.mode,
          maxOrderNotional: state.settings.maxOrderNotional,
          startedAt: state.settings.startedAt ?? null,
          lastRunAt: state.settings.lastRunAt ?? null,
          lastRunDate: state.settings.lastRunDate ?? null,
          lastRunSummary: state.settings.lastRunSummary ?? null,
        }
      : empty.settings,
    methods: state.methods.length
      ? state.methods.map((method) => ({
          methodId: method.methodId,
          label: method.label,
          symbol: method.symbol,
          active: method.active,
          lastNote: method.lastNote ?? null,
        }))
      : empty.methods,
    leaderboard: leaderboard(
      state.methods.map((method) => ({
        method: toMethod(method),
        sleeve: method,
        lastPrice: method.lastPrice ?? null,
        startPrice: method.startPrice ?? null,
      })),
    ),
    trades: state.trades.map((trade) => ({
      methodId: trade.methodId,
      label: labels.get(trade.methodId) ?? trade.methodId,
      date: trade.date,
      side: trade.side,
      symbol: trade.symbol,
      qty: trade.qty,
      price: trade.price,
      notional: trade.notional,
      reason: trade.reason,
      mode: trade.mode,
      status: trade.status,
    })),
  };
}

export async function saveAutopilotSettings(input: {
  enabled: boolean;
  mode: AutopilotMode;
  maxOrderNotional: number;
  methodToggles?: Record<string, boolean>;
  reset?: boolean;
}) {
  const client = requireClient();
  const secret = serverSecret();

  await client.mutation(api.autopilot.ensureMethods, { serverSecret: secret, methods: DEFAULT_METHODS });
  await client.mutation(api.autopilot.saveSettings, {
    serverSecret: secret,
    enabled: input.enabled,
    mode: input.mode === "paper" ? "paper" : "simulate",
    maxOrderNotional: input.maxOrderNotional,
  });

  for (const [methodId, active] of Object.entries(input.methodToggles ?? {})) {
    await client.mutation(api.autopilot.setMethodActive, { serverSecret: secret, methodId, active });
  }

  if (input.reset) {
    await client.mutation(api.autopilot.resetExperiment, { serverSecret: secret });
  }
}

export type RunResult = { ran: boolean; message: string; trades: number };

/**
 * Runs today's step for every active method. Safe to call more than once a
 * day: after the first run for a market day it returns without trading.
 */
export async function runAutopilot(): Promise<RunResult> {
  const client = requireClient();
  const secret = serverSecret();
  const state = await client.query(api.autopilot.getState, {});
  const settings = state.settings;

  if (!settings?.enabled) {
    return { ran: false, message: "Autopilot is off.", trades: 0 };
  }

  await client.mutation(api.autopilot.ensureMethods, { serverSecret: secret, methods: DEFAULT_METHODS });
  const methods = (await client.query(api.autopilot.getState, {})).methods.filter((method) => method.active);
  const symbols = Array.from(new Set(methods.map((method) => method.symbol)));
  const barsBySymbol = new Map<string, NormalizedBar[]>();

  for (const symbol of symbols) {
    try {
      barsBySymbol.set(symbol, await recentBars(symbol));
    } catch (error) {
      logServerError(error, { route: "autopilot", action: "bars" });
    }
  }

  const marketDay = latestMarketDay(barsBySymbol);
  if (!marketDay) {
    const message = "No market data from Alpaca; nothing was traded.";
    await client.mutation(api.autopilot.recordRun, { serverSecret: secret, date: "", summary: message });
    return { ran: false, message, trades: 0 };
  }

  if (settings.lastRunDate === marketDay) {
    return { ran: false, message: `Already ran for ${marketDay}.`, trades: 0 };
  }

  const usePaper = settings.mode === "paper" && paperOrdersAllowed();
  const guardrails = { ...DEFAULT_GUARDRAILS, maxOrderNotional: settings.maxOrderNotional };
  let tradeCount = 0;

  for (const stored of methods) {
    const bars = barsBySymbol.get(stored.symbol);
    if (!bars?.length) continue;

    const method = toMethod(stored);
    const step = stepMethod(method, stored, bars, guardrails);
    const lastPrice = bars.at(-1)!.close;

    if (!step.order) {
      await client.mutation(api.autopilot.recordStep, {
        serverSecret: secret,
        methodId: method.methodId,
        sleeve: pickSleeve(stored),
        lastPrice,
        note: step.note,
      });
      continue;
    }

    let status = "simulated";
    let alpacaOrderId: string | undefined;

    if (usePaper) {
      try {
        const order = await placeOrder({
          symbol: method.symbol,
          side: step.order.side,
          type: "market",
          time_in_force: "day",
          notional: step.order.side === "buy" ? step.order.notional.toFixed(2) : undefined,
          qty: step.order.side === "sell" ? step.order.qty.toFixed(6) : undefined,
        });
        status = "submitted";
        alpacaOrderId = order.id;
      } catch (error) {
        logServerError(error, { route: "autopilot", action: "paper_order" });
        // Keep the books honest: a rejected order changes nothing.
        await client.mutation(api.autopilot.recordStep, {
          serverSecret: secret,
          methodId: method.methodId,
          sleeve: pickSleeve(stored),
          lastPrice,
          note: "Paper order was rejected by Alpaca.",
          trade: { ...tradeFields(method, step.order, marketDay), mode: "paper", status: "rejected" },
        });
        continue;
      }
    }

    tradeCount += 1;
    await client.mutation(api.autopilot.recordStep, {
      serverSecret: secret,
      methodId: method.methodId,
      sleeve: pickSleeve(step.sleeve),
      lastPrice,
      note: step.note,
      trade: {
        ...tradeFields(method, step.order, marketDay),
        mode: usePaper ? "paper" : "simulate",
        status,
        alpacaOrderId,
      },
    });
  }

  const message = `${marketDay}: ${methods.length} method(s) checked, ${tradeCount} trade(s) ${usePaper ? "sent to the Alpaca paper account" : "simulated"}.`;
  await client.mutation(api.autopilot.recordRun, { serverSecret: secret, date: marketDay, summary: message });
  return { ran: true, message, trades: tradeCount };
}

async function recentBars(symbol: string) {
  const end = new Date();
  const start = new Date(end.getTime() - 400 * 86_400_000);
  const bars = await getBars(symbol, {
    timeframe: "1Day",
    start: start.toISOString(),
    end: end.toISOString(),
    limit: 1000,
  });

  return bars.slice(-BARS_NEEDED);
}

function latestMarketDay(barsBySymbol: Map<string, NormalizedBar[]>) {
  let latest = 0;
  barsBySymbol.forEach((bars) => {
    latest = Math.max(latest, bars.at(-1)?.time ?? 0);
  });

  return latest ? isoDate(latest) : null;
}

function tradeFields(method: AutopilotMethod, order: NonNullable<ReturnType<typeof stepMethod>["order"]>, date: string) {
  return {
    date,
    side: order.side,
    symbol: method.symbol,
    qty: order.qty,
    price: order.price,
    notional: order.notional,
    reason: order.reason,
  };
}

function pickSleeve(sleeve: { cash: number; qty: number; cost: number; tradeCount: number; lastTradeDate?: string }) {
  return {
    cash: sleeve.cash,
    qty: sleeve.qty,
    cost: sleeve.cost,
    tradeCount: sleeve.tradeCount,
    lastTradeDate: sleeve.lastTradeDate,
  };
}

function toMethod(stored: { methodId: string; label: string; strategy: string; symbol: string; params: unknown; budget: number }): AutopilotMethod {
  return {
    methodId: stored.methodId,
    label: stored.label,
    strategy: stored.strategy as StrategyType,
    symbol: stored.symbol,
    params: (stored.params ?? {}) as AutopilotMethod["params"],
    budget: stored.budget,
  };
}

function requireClient() {
  const client = convex();
  if (!client || !serverSecret()) {
    throw new Error("Autopilot is not configured: set NEXT_PUBLIC_CONVEX_URL and AUTOPILOT_SERVER_SECRET.");
  }

  return client;
}
