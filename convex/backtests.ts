import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const getBarsCache = query({
  args: { cacheKey: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db.query("barsCache").withIndex("by_cacheKey", (q) => q.eq("cacheKey", args.cacheKey)).first();
  },
});

export const putBarsCache = mutation({
  args: {
    cacheKey: v.string(),
    symbol: v.string(),
    timeframe: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    bars: v.array(v.object({
      time: v.number(),
      open: v.number(),
      high: v.number(),
      low: v.number(),
      close: v.number(),
      volume: v.number(),
    })),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("barsCache").withIndex("by_cacheKey", (q) => q.eq("cacheKey", args.cacheKey)).first();
    const value = {
      cacheKey: args.cacheKey,
      symbol: args.symbol,
      timeframe: args.timeframe,
      startDate: args.startDate,
      endDate: args.endDate,
      bars: args.bars,
      createdAt: Date.now(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, value);
      return existing._id;
    }

    return await ctx.db.insert("barsCache", value);
  },
});

export const listSavedStrategies = query({
  args: { userId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = args.userId ?? "demo-user";
    const strategies = await ctx.db.query("savedStrategies").withIndex("by_userId", (q) => q.eq("userId", userId)).collect();
    return strategies.sort((left, right) => right.createdAt - left.createdAt);
  },
});

export const saveStrategy = mutation({
  args: {
    userId: v.optional(v.string()),
    name: v.string(),
    strategyType: v.string(),
    params: v.any(),
    symbol: v.string(),
    initialCapital: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("savedStrategies", {
      userId: args.userId ?? "demo-user",
      name: args.name,
      strategyType: args.strategyType,
      params: args.params,
      symbol: args.symbol,
      initialCapital: args.initialCapital,
      createdAt: Date.now(),
    });
  },
});

export const deleteSavedStrategy = mutation({
  args: { id: v.id("savedStrategies") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});
