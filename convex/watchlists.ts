import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

const DEFAULT_USER_ID = "demo-user";

async function nextWatchlistOrder(ctx: MutationCtx, userId: string) {
  const watchlists = await ctx.db
    .query("watchlists")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .collect();

  return watchlists.length === 0
    ? 0
    : Math.max(...watchlists.map((watchlist) => watchlist.order)) + 1;
}

async function nextItemOrder(
  ctx: MutationCtx,
  watchlistId: Id<"watchlists">,
) {
  const items = await ctx.db
    .query("watchlistItems")
    .withIndex("by_watchlistId", (q) => q.eq("watchlistId", watchlistId))
    .collect();

  return items.length === 0 ? 0 : Math.max(...items.map((item) => item.order)) + 1;
}

export const listWatchlists = query({
  args: {
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const watchlists = await ctx.db
      .query("watchlists")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();

    const sortedWatchlists = watchlists.sort((a, b) => a.order - b.order);

    return await Promise.all(
      sortedWatchlists.map(async (watchlist) => {
        const items = await ctx.db
          .query("watchlistItems")
          .withIndex("by_watchlistId", (q) => q.eq("watchlistId", watchlist._id))
          .collect();

        return {
          ...watchlist,
          items: items.sort((a, b) => a.order - b.order),
        };
      }),
    );
  },
});

export const createWatchlist = mutation({
  args: {
    name: v.string(),
    userId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    const userId = args.userId ?? DEFAULT_USER_ID;

    if (!name) {
      throw new Error("Watchlist name is required.");
    }

    return await ctx.db.insert("watchlists", {
      userId,
      name,
      order: await nextWatchlistOrder(ctx, userId),
      createdAt: Date.now(),
    });
  },
});

export const renameWatchlist = mutation({
  args: {
    id: v.id("watchlists"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();

    if (!name) {
      throw new Error("Watchlist name is required.");
    }

    await ctx.db.patch(args.id, { name });
  },
});

export const deleteWatchlist = mutation({
  args: {
    id: v.id("watchlists"),
  },
  handler: async (ctx, args) => {
    const items = await ctx.db
      .query("watchlistItems")
      .withIndex("by_watchlistId", (q) => q.eq("watchlistId", args.id))
      .collect();

    await Promise.all(items.map((item) => ctx.db.delete(item._id)));
    await ctx.db.delete(args.id);
  },
});

export const reorderWatchlists = mutation({
  args: {
    orderedIds: v.array(v.id("watchlists")),
  },
  handler: async (ctx, args) => {
    await Promise.all(
      args.orderedIds.map((id, order) => ctx.db.patch(id, { order })),
    );
  },
});

export const addToWatchlist = mutation({
  args: {
    watchlistId: v.id("watchlists"),
    symbol: v.string(),
  },
  handler: async (ctx, args) => {
    const symbol = args.symbol.trim().toUpperCase();

    if (!symbol) {
      throw new Error("Symbol is required.");
    }

    const existing = await ctx.db
      .query("watchlistItems")
      .withIndex("by_watchlist_symbol", (q) =>
        q.eq("watchlistId", args.watchlistId).eq("symbol", symbol),
      )
      .unique();

    if (existing) {
      return existing._id;
    }

    return await ctx.db.insert("watchlistItems", {
      watchlistId: args.watchlistId,
      symbol,
      order: await nextItemOrder(ctx, args.watchlistId),
      addedAt: Date.now(),
    });
  },
});

export const removeFromWatchlist = mutation({
  args: {
    itemId: v.id("watchlistItems"),
  },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.itemId);
  },
});

export const reorderWatchlistItems = mutation({
  args: {
    watchlistId: v.id("watchlists"),
    orderedIds: v.array(v.id("watchlistItems")),
  },
  handler: async (ctx, args) => {
    const items = await ctx.db
      .query("watchlistItems")
      .withIndex("by_watchlistId", (q) => q.eq("watchlistId", args.watchlistId))
      .collect();
    const allowedIds = new Set(items.map((item) => item._id));

    await Promise.all(
      args.orderedIds
        .filter((id) => allowedIds.has(id))
        .map((id, order) => ctx.db.patch(id, { order })),
    );
  },
});
