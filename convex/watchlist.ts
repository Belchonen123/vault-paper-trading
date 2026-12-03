import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("watchlist").order("desc").collect();
  },
});

export const add = mutation({
  args: {
    symbol: v.string(),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const symbol = args.symbol.trim().toUpperCase();

    return await ctx.db.insert("watchlist", {
      symbol,
      name: args.name,
      createdAt: Date.now(),
    });
  },
});
