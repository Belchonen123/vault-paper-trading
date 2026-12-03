import { action, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

const DEFAULT_USER_ID = "demo-user";
const DEFAULT_ALERT_TYPES = ["price_alert", "order_fill", "milestone"];

type LatestPrice = {
  price: number;
  dayChangePercent: number;
};

export const listPriceAlerts = query({
  args: {
    userId: v.optional(v.string()),
    symbol: v.optional(v.string()),
    includeTriggered: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = args.userId ?? DEFAULT_USER_ID;
    const alerts = args.symbol
      ? await ctx.db
          .query("priceAlerts")
          .withIndex("by_user_symbol", (q) => q.eq("userId", userId).eq("symbol", args.symbol!.toUpperCase()))
          .collect()
      : await ctx.db.query("priceAlerts").withIndex("by_userId", (q) => q.eq("userId", userId)).collect();

    return alerts
      .filter((alert) => args.includeTriggered || !alert.triggered)
      .sort((left, right) => right.createdAt - left.createdAt);
  },
});

export const createPriceAlert = mutation({
  args: {
    userId: v.optional(v.string()),
    symbol: v.string(),
    condition: v.union(v.literal("above"), v.literal("below"), v.literal("change_percent")),
    value: v.number(),
  },
  handler: async (ctx, args) => {
    const userId = args.userId ?? DEFAULT_USER_ID;
    const symbol = args.symbol.toUpperCase();
    const active = await ctx.db
      .query("priceAlerts")
      .withIndex("by_user_symbol", (q) => q.eq("userId", userId).eq("symbol", symbol))
      .collect();
    const duplicate = active.find(
      (alert) => !alert.triggered && alert.condition === args.condition && alert.value === args.value,
    );

    if (duplicate) {
      return duplicate._id;
    }

    return await ctx.db.insert("priceAlerts", {
      userId,
      symbol,
      condition: args.condition,
      value: args.value,
      triggered: false,
      createdAt: Date.now(),
    });
  },
});

export const deletePriceAlert = mutation({
  args: {
    alertId: v.id("priceAlerts"),
  },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.alertId);
  },
});

export const listNotifications = query({
  args: {
    userId: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId ?? DEFAULT_USER_ID))
      .collect();

    return notifications.sort((left, right) => right.createdAt - left.createdAt).slice(0, args.limit ?? 50);
  },
});

export const unreadCount = query({
  args: {
    userId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId ?? DEFAULT_USER_ID))
      .collect();

    return notifications.filter((notification) => !notification.read).length;
  },
});

export const markNotificationRead = mutation({
  args: {
    notificationId: v.id("notifications"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.notificationId, { read: true });
  },
});

export const markAllNotificationsRead = mutation({
  args: {
    userId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId ?? DEFAULT_USER_ID))
      .collect();

    await Promise.all(notifications.filter((notification) => !notification.read).map((notification) => ctx.db.patch(notification._id, { read: true })));
  },
});

export const clearNotifications = mutation({
  args: {
    userId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId ?? DEFAULT_USER_ID))
      .collect();

    await Promise.all(notifications.map((notification) => ctx.db.delete(notification._id)));
  },
});

export const getPreferences = query({
  args: {
    userId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = args.userId ?? DEFAULT_USER_ID;
    const existing = await ctx.db
      .query("notificationPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    return existing ?? {
      _id: null,
      userId,
      emailEnabled: false,
      pushEnabled: false,
      alertTypes: DEFAULT_ALERT_TYPES,
      emailAddress: "",
    };
  },
});

export const updatePreferences = mutation({
  args: {
    userId: v.optional(v.string()),
    emailEnabled: v.boolean(),
    pushEnabled: v.boolean(),
    alertTypes: v.array(v.string()),
    emailAddress: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = args.userId ?? DEFAULT_USER_ID;
    const existing = await ctx.db
      .query("notificationPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();
    const value = {
      userId,
      emailEnabled: args.emailEnabled,
      pushEnabled: args.pushEnabled,
      alertTypes: args.alertTypes,
      emailAddress: args.emailAddress,
    };

    if (existing) {
      await ctx.db.patch(existing._id, value);
      return existing._id;
    }

    return await ctx.db.insert("notificationPreferences", value);
  },
});

export const createOrderFillNotification = mutation({
  args: {
    userId: v.optional(v.string()),
    symbol: v.string(),
    side: v.string(),
    qty: v.number(),
    price: v.number(),
    orderId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await createNotification(ctx, {
      userId: args.userId ?? DEFAULT_USER_ID,
      type: "order_fill",
      title: `${args.symbol} order filled`,
      body: `Your ${args.symbol} ${args.side} order filled at ${formatMoney(args.price)} for ${formatQuantity(args.qty)}.`,
      link: `/stocks/${encodeURIComponent(args.symbol.replace("/", "-"))}`,
    });
  },
});

export const createTestNotification = mutation({
  args: {
    userId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await createNotification(ctx, {
      userId: args.userId ?? DEFAULT_USER_ID,
      type: "milestone",
      title: "Notifications are working",
      body: "This is a test notification from Vault.",
      link: "/profile/notifications",
    });
  },
});

export const getActiveAlertsForEvaluation = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("priceAlerts").withIndex("by_triggered", (q) => q.eq("triggered", false)).collect();
  },
});

export const getPreferenceForUser = internalQuery({
  args: {
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("notificationPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();
  },
});

export const triggerPriceAlert = internalMutation({
  args: {
    alertId: v.id("priceAlerts"),
    title: v.string(),
    body: v.string(),
    link: v.string(),
  },
  handler: async (ctx, args) => {
    const alert = await ctx.db.get(args.alertId);
    if (!alert || alert.triggered) return null;

    const now = Date.now();
    await ctx.db.patch(alert._id, { triggered: true, triggeredAt: now });
    return await createNotification(ctx, {
      userId: alert.userId,
      type: "price_alert",
      title: args.title,
      body: args.body,
      link: args.link,
      createdAt: now,
    });
  },
});

export const createMilestoneNotification = internalMutation({
  args: {
    userId: v.string(),
    title: v.string(),
    body: v.string(),
    link: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await createNotification(ctx, {
      userId: args.userId,
      type: "milestone",
      title: args.title,
      body: args.body,
      link: args.link ?? "/dashboard",
    });
  },
});

export const evaluatePriceAlerts = internalAction({
  args: {},
  handler: async (ctx) => {
    const alerts = await ctx.runQuery(internal.notifications.getActiveAlertsForEvaluation, {});
    const symbols = Array.from(new Set(alerts.map((alert) => alert.symbol)));
    const prices = new Map<string, LatestPrice>();

    await Promise.all(symbols.map(async (symbol) => {
      const price = await fetchLatestPrice(symbol).catch(() => null);
      if (price) prices.set(symbol, price);
    }));

    for (const alert of alerts) {
      const latest = prices.get(alert.symbol);
      if (!latest) continue;

      const didTrigger =
        alert.condition === "above"
          ? latest.price >= alert.value
          : alert.condition === "below"
            ? latest.price <= alert.value
            : Math.abs(latest.dayChangePercent) >= alert.value / 100;

      if (!didTrigger) continue;

      const title = `${alert.symbol} price alert`;
      const body = alert.condition === "change_percent"
        ? `${alert.symbol} moved ${formatPercent(latest.dayChangePercent)} today.`
        : `${alert.symbol} is ${alert.condition} ${formatMoney(alert.value)} at ${formatMoney(latest.price)}.`;
      const link = `/stocks/${encodeURIComponent(alert.symbol.replace("/", "-"))}`;

      await ctx.runMutation(internal.notifications.triggerPriceAlert, {
        alertId: alert._id,
        title,
        body,
        link,
      });
      const preferences = await ctx.runQuery(internal.notifications.getPreferenceForUser, { userId: alert.userId });
      if (preferences?.emailEnabled && preferences.emailAddress && preferences.alertTypes.includes("price_alert")) {
        await sendResendEmail(preferences.emailAddress, title, body);
      }
    }
  },
});

export const checkPortfolioMilestones = internalAction({
  args: {},
  handler: async (ctx) => {
    const equity = await fetchAccountEquity().catch(() => null);
    if (!equity) return;

    const thresholds = [10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000];
    const crossed = thresholds.filter((threshold) => equity >= threshold).at(-1);
    if (!crossed) return;

    await ctx.runMutation(internal.notifications.createMilestoneNotification, {
      userId: DEFAULT_USER_ID,
      title: `${formatMoney(crossed)} milestone reached`,
      body: `Your paper portfolio equity is now ${formatMoney(equity)}.`,
      link: "/dashboard/analytics",
    });
    const preferences = await ctx.runQuery(internal.notifications.getPreferenceForUser, { userId: DEFAULT_USER_ID });
    if (preferences?.emailEnabled && preferences.emailAddress && preferences.alertTypes.includes("milestone")) {
      await sendResendEmail(
        preferences.emailAddress,
        `${formatMoney(crossed)} milestone reached`,
        `Your paper portfolio equity is now ${formatMoney(equity)}.`,
      );
    }
  },
});

export const runPriceAlertCheckNow = action({
  args: {},
  handler: async (ctx) => {
    await ctx.runAction(internal.notifications.evaluatePriceAlerts, {});
  },
});

async function createNotification(
  ctx: {
    db: {
      insert: (table: "notifications", value: {
        userId: string;
        type: string;
        title: string;
        body: string;
        link?: string;
        read: boolean;
        createdAt: number;
      }) => Promise<unknown>;
    };
  },
  input: {
    userId: string;
    type: string;
    title: string;
    body: string;
    link?: string;
    createdAt?: number;
  },
) {
  return await ctx.db.insert("notifications", {
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    link: input.link,
    read: false,
    createdAt: input.createdAt ?? Date.now(),
  });
}

async function fetchLatestPrice(symbol: string): Promise<LatestPrice | null> {
  const key = process.env.APCA_API_KEY_ID;
  const secret = process.env.APCA_API_SECRET_KEY;
  if (!key || !secret) return null;

  const isCrypto = symbol.includes("/");
  const endpoint = isCrypto
    ? `https://data.alpaca.markets/v1beta3/crypto/us/latest/trades?symbols=${encodeURIComponent(symbol)}`
    : `https://data.alpaca.markets/v2/stocks/${encodeURIComponent(symbol)}/trades/latest?feed=iex`;
  const response = await fetch(endpoint, {
    headers: {
      "APCA-API-KEY-ID": key,
      "APCA-API-SECRET-KEY": secret,
    },
  });
  if (!response.ok) return null;
  const data = await response.json();
  const trade = isCrypto ? data.trades?.[symbol] : data.trade;
  const price = Number(trade?.p ?? 0);
  if (!Number.isFinite(price) || price <= 0) return null;

  const previousClose = await fetchPreviousClose(symbol, isCrypto).catch(() => null);
  const dayChangePercent = previousClose && previousClose > 0 ? (price - previousClose) / previousClose : 0;

  return { price, dayChangePercent };
}

async function fetchPreviousClose(symbol: string, isCrypto: boolean) {
  const key = process.env.APCA_API_KEY_ID;
  const secret = process.env.APCA_API_SECRET_KEY;
  if (!key || !secret) return null;

  const endpoint = isCrypto
    ? `https://data.alpaca.markets/v1beta3/crypto/us/bars?symbols=${encodeURIComponent(symbol)}&timeframe=1Day&limit=2`
    : `https://data.alpaca.markets/v2/stocks/${encodeURIComponent(symbol)}/bars?timeframe=1Day&limit=2&feed=iex`;
  const response = await fetch(endpoint, {
    headers: {
      "APCA-API-KEY-ID": key,
      "APCA-API-SECRET-KEY": secret,
    },
  });
  if (!response.ok) return null;
  const data = await response.json();
  const bars = isCrypto ? data.bars?.[symbol] : data.bars;
  const previous = Array.isArray(bars) ? bars.at(-2) ?? bars.at(-1) : null;

  return previous ? Number(previous.c) : null;
}

async function fetchAccountEquity() {
  const key = process.env.APCA_API_KEY_ID;
  const secret = process.env.APCA_API_SECRET_KEY;
  if (!key || !secret) return null;

  const response = await fetch("https://paper-api.alpaca.markets/v2/account", {
    headers: {
      "APCA-API-KEY-ID": key,
      "APCA-API-SECRET-KEY": secret,
    },
  });
  if (!response.ok) return null;
  const account = await response.json();
  return Number(account.equity);
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
}

function formatPercent(value: number) {
  return new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 }).format(value);
}

async function sendResendEmail(to: string, subject: string, body: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM_EMAIL ?? "Vault <onboarding@resend.dev>",
      to,
      subject,
      html: `<div style="background:#0A0A0A;color:#fff;font-family:Inter,Arial,sans-serif;padding:32px"><div style="max-width:560px;margin:0 auto"><p style="color:#00C805;text-transform:uppercase;letter-spacing:2px;font-size:12px">Vault notification</p><h1>${escapeHtml(subject)}</h1><div style="background:#1A1A1A;border:1px solid #2A2A2A;border-radius:8px;padding:18px;color:#D1D5DB">${escapeHtml(body)}</div><p style="color:#9CA3AF;font-size:12px">Paper trading only. Not investment advice.</p></div></div>`,
    }),
  });
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
