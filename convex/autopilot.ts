import { internalAction, mutation, query } from "./_generated/server";
import { v } from "convex/values";

/**
 * Storage for autopilot experiments (see lib/autopilot/engine.ts).
 *
 * Anyone who knows a Convex deployment URL can call its public functions, so
 * every write here requires AUTOPILOT_SERVER_SECRET, which only the Next.js
 * server and this deployment know. Reads are public: the results page shows
 * them to visitors.
 */

const SETTINGS_KEY = "default";

function assertServer(secret: string) {
  const expected = process.env.AUTOPILOT_SERVER_SECRET;
  if (!expected || secret !== expected) {
    throw new Error("Not allowed.");
  }
}

export const getState = query({
  args: {},
  handler: async (ctx) => {
    const settings = await ctx.db
      .query("autopilotSettings")
      .withIndex("by_key", (q) => q.eq("key", SETTINGS_KEY))
      .first();
    const methods = await ctx.db.query("autopilotMethods").collect();
    const trades = await ctx.db.query("autopilotTrades").withIndex("by_createdAt").order("desc").take(30);

    return { settings, methods, trades };
  },
});

export const saveSettings = mutation({
  args: {
    serverSecret: v.string(),
    enabled: v.boolean(),
    mode: v.union(v.literal("simulate"), v.literal("paper")),
    maxOrderNotional: v.number(),
  },
  handler: async (ctx, args) => {
    assertServer(args.serverSecret);
    const now = Date.now();
    const existing = await ctx.db
      .query("autopilotSettings")
      .withIndex("by_key", (q) => q.eq("key", SETTINGS_KEY))
      .first();
    const value = {
      enabled: args.enabled,
      mode: args.mode,
      maxOrderNotional: Math.min(Math.max(args.maxOrderNotional, 10), 10_000),
      updatedAt: now,
    };

    if (existing) {
      await ctx.db.patch(existing._id, {
        ...value,
        startedAt: existing.startedAt ?? (args.enabled ? now : undefined),
      });
    } else {
      await ctx.db.insert("autopilotSettings", {
        key: SETTINGS_KEY,
        ...value,
        startedAt: args.enabled ? now : undefined,
      });
    }
  },
});

/** Creates any default methods that do not exist yet; leaves existing ones alone. */
export const ensureMethods = mutation({
  args: {
    serverSecret: v.string(),
    methods: v.array(
      v.object({
        methodId: v.string(),
        label: v.string(),
        strategy: v.string(),
        symbol: v.string(),
        params: v.any(),
        budget: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    assertServer(args.serverSecret);
    for (const method of args.methods) {
      const existing = await ctx.db
        .query("autopilotMethods")
        .withIndex("by_methodId", (q) => q.eq("methodId", method.methodId))
        .first();
      if (existing) continue;

      await ctx.db.insert("autopilotMethods", {
        ...method,
        active: true,
        cash: method.budget,
        qty: 0,
        cost: 0,
        tradeCount: 0,
        updatedAt: Date.now(),
      });
    }
  },
});

export const setMethodActive = mutation({
  args: { serverSecret: v.string(), methodId: v.string(), active: v.boolean() },
  handler: async (ctx, args) => {
    assertServer(args.serverSecret);
    const method = await ctx.db
      .query("autopilotMethods")
      .withIndex("by_methodId", (q) => q.eq("methodId", args.methodId))
      .first();
    if (method) {
      await ctx.db.patch(method._id, { active: args.active, updatedAt: Date.now() });
    }
  },
});

/** Saves one method's result for the day, and the trade it made if any. */
export const recordStep = mutation({
  args: {
    serverSecret: v.string(),
    methodId: v.string(),
    sleeve: v.object({
      cash: v.number(),
      qty: v.number(),
      cost: v.number(),
      tradeCount: v.number(),
      lastTradeDate: v.optional(v.string()),
    }),
    lastPrice: v.number(),
    note: v.string(),
    trade: v.optional(
      v.object({
        date: v.string(),
        side: v.union(v.literal("buy"), v.literal("sell")),
        symbol: v.string(),
        qty: v.number(),
        price: v.number(),
        notional: v.number(),
        reason: v.string(),
        mode: v.union(v.literal("simulate"), v.literal("paper")),
        alpacaOrderId: v.optional(v.string()),
        status: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    assertServer(args.serverSecret);
    const method = await ctx.db
      .query("autopilotMethods")
      .withIndex("by_methodId", (q) => q.eq("methodId", args.methodId))
      .first();
    if (!method) return;

    await ctx.db.patch(method._id, {
      ...args.sleeve,
      lastPrice: args.lastPrice,
      startPrice: method.startPrice ?? args.lastPrice,
      lastNote: args.note,
      updatedAt: Date.now(),
    });

    if (args.trade) {
      await ctx.db.insert("autopilotTrades", { methodId: args.methodId, ...args.trade, createdAt: Date.now() });
    }
  },
});

export const recordRun = mutation({
  args: { serverSecret: v.string(), date: v.string(), summary: v.string() },
  handler: async (ctx, args) => {
    assertServer(args.serverSecret);
    const settings = await ctx.db
      .query("autopilotSettings")
      .withIndex("by_key", (q) => q.eq("key", SETTINGS_KEY))
      .first();
    if (settings) {
      await ctx.db.patch(settings._id, { lastRunDate: args.date, lastRunAt: Date.now(), lastRunSummary: args.summary });
    }
  },
});

/** Clears every method's results and trades so a new experiment starts from its budget. */
export const resetExperiment = mutation({
  args: { serverSecret: v.string() },
  handler: async (ctx, args) => {
    assertServer(args.serverSecret);
    const methods = await ctx.db.query("autopilotMethods").collect();
    for (const method of methods) {
      await ctx.db.patch(method._id, {
        cash: method.budget,
        qty: 0,
        cost: 0,
        tradeCount: 0,
        lastTradeDate: undefined,
        startPrice: undefined,
        lastPrice: undefined,
        lastNote: "Experiment reset.",
        updatedAt: Date.now(),
      });
    }
    const trades = await ctx.db.query("autopilotTrades").collect();
    for (const trade of trades) await ctx.db.delete(trade._id);

    const settings = await ctx.db
      .query("autopilotSettings")
      .withIndex("by_key", (q) => q.eq("key", SETTINGS_KEY))
      .first();
    if (settings) {
      await ctx.db.patch(settings._id, { startedAt: Date.now(), lastRunDate: undefined, lastRunSummary: undefined });
    }
  },
});

/**
 * Weekday cron: asks the website to run today's step. The strategies live in
 * the Next.js app (shared with the backtester), so the run happens there.
 * Does nothing until AUTOPILOT_RUN_URL and AUTOPILOT_SERVER_SECRET are set.
 */
export const triggerDailyRun = internalAction({
  args: {},
  handler: async () => {
    const url = process.env.AUTOPILOT_RUN_URL;
    const secret = process.env.AUTOPILOT_SERVER_SECRET;
    if (!url || !secret) return { skipped: "AUTOPILOT_RUN_URL or AUTOPILOT_SERVER_SECRET is not set." };

    const response = await fetch(url, { method: "POST", headers: { "x-autopilot-secret": secret } });
    return { status: response.status };
  },
});
