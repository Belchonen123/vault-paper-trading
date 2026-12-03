import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { v } from "convex/values";

const DAY = 86_400_000;

export const recordUsageEvent = mutation({
  args: {
    userId: v.string(),
    event: v.string(),
    properties: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("adminUsageEvents", {
      userId: args.userId,
      event: args.event,
      properties: args.properties,
      createdAt: Date.now(),
    });
  },
});

export const getAdminStats = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const [events, alerts, messages, prefs, costs, monitorRuns] = await Promise.all([
      ctx.db.query("adminUsageEvents").collect(),
      ctx.db.query("priceAlerts").collect(),
      ctx.db.query("assistantMessages").collect(),
      ctx.db.query("notificationPreferences").collect(),
      ctx.db.query("dailyCostSnapshots").withIndex("by_date").collect(),
      ctx.db.query("syntheticMonitorRuns").withIndex("by_createdAt").collect(),
    ]);
    const users = new Set([
      ...events.map((event) => event.userId),
      ...alerts.map((alert) => alert.userId),
      ...prefs.map((pref) => pref.userId),
    ]);
    const today = now - DAY;
    const week = now - DAY * 7;
    const orderEvents = events.filter((event) => event.event === "first_trade_placed" || event.event === "order_placed");
    const assistantToday = events.filter((event) => event.event === "assistant_message_sent" && event.createdAt >= today).length;
    const userOrderCounts = new Map<string, { userId: string; orders: number; notional: number }>();

    for (const event of orderEvents) {
      const existing = userOrderCounts.get(event.userId) ?? { userId: event.userId, orders: 0, notional: 0 };
      const properties = event.properties as { notional?: number } | undefined;
      existing.orders += 1;
      existing.notional += Number(properties?.notional ?? 0);
      userOrderCounts.set(event.userId, existing);
    }

    return {
      users: {
        today: new Set(events.filter((event) => event.createdAt >= today).map((event) => event.userId)).size,
        week: new Set(events.filter((event) => event.createdAt >= week).map((event) => event.userId)).size,
        allTime: users.size,
      },
      dau: Array.from({ length: 7 }).map((_, index) => {
        const start = now - DAY * (6 - index);
        const end = start + DAY;
        return {
          label: new Date(start).toLocaleDateString("en-US", { weekday: "short" }),
          users: new Set(events.filter((event) => event.createdAt >= start && event.createdAt < end).map((event) => event.userId)).size,
        };
      }),
      ordersPlaced: orderEvents.length,
      notionalTraded: orderEvents.reduce((sum, event) => sum + Number((event.properties as { notional?: number } | undefined)?.notional ?? 0), 0),
      assistantMessagesToday: assistantToday || messages.filter((message) => message.role === "user" && message.createdAt >= today).length,
      activePriceAlerts: alerts.filter((alert) => !alert.triggered).length,
      recentSignups: events
        .filter((event) => event.event === "signup_completed")
        .sort((left, right) => right.createdAt - left.createdAt)
        .slice(0, 20)
        .map((event) => ({
          userId: anonymize(event.userId),
          email: redactEmail(String((event.properties as { email?: string } | undefined)?.email ?? "")),
          createdAt: event.createdAt,
        })),
      topUsers: Array.from(userOrderCounts.values())
        .sort((left, right) => right.orders - left.orders)
        .slice(0, 10)
        .map((user) => ({ ...user, userId: anonymize(user.userId) })),
      recentErrors: events
        .filter((event) => event.event === "error_captured")
        .sort((left, right) => right.createdAt - left.createdAt)
        .slice(0, 10),
      costs: costs.sort((left, right) => left.date.localeCompare(right.date)).slice(-14),
      monitor: monitorRuns.sort((left, right) => right.createdAt - left.createdAt).slice(0, 20),
    };
  },
});

export const broadcastNotification = mutation({
  args: {
    title: v.string(),
    body: v.string(),
    link: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const prefs = await ctx.db.query("notificationPreferences").collect();
    const userIds = Array.from(new Set(prefs.map((pref) => pref.userId)));
    await Promise.all(userIds.map((userId) => ctx.db.insert("notifications", {
      userId,
      type: "admin_broadcast",
      title: args.title,
      body: args.body,
      link: args.link,
      read: false,
      createdAt: Date.now(),
    })));

    return { sent: userIds.length };
  },
});

export const getSyntheticFailureStreak = internalQuery({
  args: {},
  handler: async (ctx) => {
    const runs = await ctx.db.query("syntheticMonitorRuns").withIndex("by_createdAt").collect();
    return runs.sort((left, right) => right.createdAt - left.createdAt).slice(0, 3).filter((run) => run.status === "failed").length;
  },
});

export const recordSyntheticRun = internalMutation({
  args: {
    status: v.union(v.literal("ok"), v.literal("failed")),
    target: v.string(),
    durationMs: v.number(),
    statusCode: v.optional(v.number()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("syntheticMonitorRuns", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

export const recordDailyCostSnapshot = internalMutation({
  args: {},
  handler: async (ctx) => {
    const date = new Date().toISOString().slice(0, 10);
    const anthropicUsd = Number(process.env.ESTIMATED_ANTHROPIC_DAILY_USD ?? 0);
    const vercelUsd = Number(process.env.ESTIMATED_VERCEL_DAILY_USD ?? 0);
    const convexUsd = Number(process.env.ESTIMATED_CONVEX_DAILY_USD ?? 0);
    const resendUsd = Number(process.env.ESTIMATED_RESEND_DAILY_USD ?? 0);
    const totalUsd = anthropicUsd + vercelUsd + convexUsd + resendUsd;
    const existing = await ctx.db.query("dailyCostSnapshots").withIndex("by_date", (q) => q.eq("date", date)).first();
    const payload = { date, anthropicUsd, vercelUsd, convexUsd, resendUsd, totalUsd, createdAt: Date.now() };

    if (existing) {
      await ctx.db.patch(existing._id, payload);
      return existing._id;
    }

    return await ctx.db.insert("dailyCostSnapshots", payload);
  },
});

function anonymize(userId: string) {
  return `User_${userId.slice(-5).padStart(5, "x")}`;
}

function redactEmail(email: string) {
  if (!email || !email.includes("@")) return "";
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}***@${domain}`;
}
