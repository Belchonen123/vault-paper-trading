import { action, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

import { FAST_MODEL } from "./aiModels";

const DEFAULT_USER_ID = "demo-user";
const symbolsFallback = ["AAPL", "MSFT", "NVDA", "SPY", "QQQ"];

type PositionSummary = { symbol: string; qty: number; marketValue: number; unrealizedPlPercent: number };
type WatchlistSummary = { name: string; symbols: string[] };
type MarketContext = Awaited<ReturnType<typeof getCommonMarketContext>>;
type BriefingInput = {
  firstName: string;
  date: string;
  positions: PositionSummary[];
  watchlists: WatchlistSummary[];
  common: MarketContext;
  news: string;
  earnings: string;
};
type EconomicCalendarItem = { event?: string; time?: string };
type EarningsCalendarItem = { symbol?: string; hour?: string; epsEstimate?: number | string | null };

export const getTodayBriefing = query({
  args: { userId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = args.userId ?? DEFAULT_USER_ID;
    const today = todayKey();
    return await ctx.db.query("briefings").withIndex("by_user_date", (q) => q.eq("userId", userId).eq("date", today)).first();
  },
});

export const listBriefings = query({
  args: { userId: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = args.userId ?? DEFAULT_USER_ID;
    const briefings = await ctx.db.query("briefings").withIndex("by_userId", (q) => q.eq("userId", userId)).collect();
    return briefings.sort((left, right) => right.generatedAt - left.generatedAt).slice(0, args.limit ?? 30);
  },
});

export const markOpened = mutation({
  args: { id: v.id("briefings") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { opened: true });
  },
});

export const getPreferences = query({
  args: { userId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = args.userId ?? DEFAULT_USER_ID;
    const existing = await ctx.db.query("briefingPreferences").withIndex("by_userId", (q) => q.eq("userId", userId)).first();
    return existing ?? {
      _id: null,
      userId,
      enabled: true,
      deliveryTime: "07:00",
      channels: ["app"],
      emailAddress: "",
      voice: "browser",
      smartTriggers: ["major_market_move", "earnings", "fed", "economic_release"],
    };
  },
});

export const updatePreferences = mutation({
  args: {
    userId: v.optional(v.string()),
    enabled: v.boolean(),
    deliveryTime: v.string(),
    channels: v.array(v.string()),
    emailAddress: v.optional(v.string()),
    voice: v.optional(v.string()),
    smartTriggers: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const userId = args.userId ?? DEFAULT_USER_ID;
    const existing = await ctx.db.query("briefingPreferences").withIndex("by_userId", (q) => q.eq("userId", userId)).first();
    const value = {
      userId,
      enabled: args.enabled,
      deliveryTime: args.deliveryTime,
      channels: args.channels,
      emailAddress: args.emailAddress,
      voice: args.voice,
      smartTriggers: args.smartTriggers,
    };
    if (existing) {
      await ctx.db.patch(existing._id, value);
      return existing._id;
    }
    return await ctx.db.insert("briefingPreferences", value);
  },
});

export const getOptedInUsers = internalQuery({
  args: {},
  handler: async (ctx) => {
    const preferences = await ctx.db.query("briefingPreferences").collect();
    const opted = preferences.filter((pref) => pref.enabled);
    return opted.length ? opted : [{
      userId: DEFAULT_USER_ID,
      enabled: true,
      deliveryTime: "07:00",
      channels: ["app"],
      emailAddress: undefined,
      voice: "browser",
      smartTriggers: ["major_market_move", "earnings", "fed", "economic_release"],
    }];
  },
});

export const getWatchlistsForUser = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const lists = await ctx.db.query("watchlists").withIndex("by_userId", (q) => q.eq("userId", args.userId)).collect();
    return await Promise.all(lists.map(async (list) => {
      const items = await ctx.db.query("watchlistItems").withIndex("by_watchlistId", (q) => q.eq("watchlistId", list._id)).collect();
      return { name: list.name, symbols: items.map((item) => item.symbol) };
    }));
  },
});

export const upsertBriefing = internalMutation({
  args: { userId: v.string(), date: v.string(), content: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("briefings").withIndex("by_user_date", (q) => q.eq("userId", args.userId).eq("date", args.date)).first();
    const value = { userId: args.userId, date: args.date, content: args.content, generatedAt: Date.now(), opened: false };
    if (existing) {
      await ctx.db.patch(existing._id, value);
      return existing._id;
    }
    return await ctx.db.insert("briefings", value);
  },
});

export const getBriefingForUserDate = internalQuery({
  args: { userId: v.string(), date: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db.query("briefings").withIndex("by_user_date", (q) => q.eq("userId", args.userId).eq("date", args.date)).first();
  },
});

export const generateDailyBriefings = internalAction({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.runQuery(internal.briefings.getOptedInUsers, {});
    const common = await getCommonMarketContext();
    for (const pref of users) {
      const userId = pref.userId;
      const watchlists = await ctx.runQuery(internal.briefings.getWatchlistsForUser, { userId });
      const positions = await getPositions();
      const symbols = unique([
        ...positions.map((position) => position.symbol),
        ...watchlists.flatMap((watchlist) => watchlist.symbols),
      ]).slice(0, 18);
      const news = await getNewsForSymbols(symbols);
      const earnings = await getEarnings(symbols);
      const content = await generateBriefing({
        firstName: userId === DEFAULT_USER_ID ? "Trader" : "there",
        date: todayKey(),
        positions,
        watchlists,
        common,
        news,
        earnings,
      });

      await ctx.runMutation(internal.briefings.upsertBriefing, { userId, date: todayKey(), content });
    }
  },
});

export const sendDailyBriefingEmails = internalAction({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.runQuery(internal.briefings.getOptedInUsers, {});
    const common = await getCommonMarketContext();
    for (const pref of users) {
      if (!pref.channels.includes("email") && !pref.channels.includes("both")) continue;
      const briefing = await ctx.runQuery(internal.briefings.getBriefingForUserDate, { userId: pref.userId, date: todayKey() });
      if (!briefing) continue;
      await sendBriefingEmail(pref.emailAddress, briefing.content, common);
    }
  },
});

export const generateSmartTriggerBriefing = internalAction({
  args: { reason: v.string() },
  handler: async (ctx, args) => {
    const common = await getCommonMarketContext();
    if (args.reason === "major_market_move" && Math.abs(common.indices.sp500.changePercent) < 2) {
      return;
    }
    await ctx.runAction(internal.briefings.generateDailyBriefings, {});
  },
});

export const generateBriefingNow = action({
  args: {},
  handler: async (ctx) => {
    await ctx.runAction(internal.briefings.generateDailyBriefings, {});
  },
});

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function getPositions() {
  const key = process.env.APCA_API_KEY_ID;
  const secret = process.env.APCA_API_SECRET_KEY;
  if (!key || !secret) {
    return [
      { symbol: "AAPL", qty: 18, marketValue: 3420, unrealizedPlPercent: 8.4 },
      { symbol: "NVDA", qty: 8, marketValue: 7200, unrealizedPlPercent: 18.2 },
      { symbol: "SPY", qty: 12, marketValue: 6120, unrealizedPlPercent: 4.1 },
    ];
  }
  const response = await fetch("https://paper-api.alpaca.markets/v2/positions", {
    headers: { "APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret },
  });
  if (!response.ok) return [];
  const positions = await response.json();
  return (Array.isArray(positions) ? positions : []).map((position) => ({
    symbol: String(position.symbol),
    qty: Number(position.qty ?? 0),
    marketValue: Number(position.market_value ?? 0),
    unrealizedPlPercent: Number(position.unrealized_plpc ?? 0) * 100,
  }));
}

async function getCommonMarketContext() {
  const indices = {
    sp500: await getQuote("SPY"),
    nasdaq: await getQuote("QQQ"),
    dow: await getQuote("DIA"),
  };
  return {
    indices,
    asia: "Nikkei and Hang Seng were mixed overnight; Shanghai was steady in fallback market context.",
    europe: "FTSE, DAX, and CAC opened with modest moves as traders waited for US data.",
    econCalendar: await getEconomicCalendar(),
  };
}

async function getQuote(symbol: string) {
  const token = process.env.FINNHUB_API_KEY;
  if (!token) return fallbackQuote(symbol);
  const response = await fetch(`https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${token}`);
  if (!response.ok) return fallbackQuote(symbol);
  const quote = await response.json();
  return { symbol, changePercent: Number(quote.dp ?? 0), price: Number(quote.c ?? 0) };
}

function fallbackQuote(symbol: string) {
  const values: Record<string, number> = { SPY: 0.42, QQQ: 0.68, DIA: 0.21 };
  return { symbol, changePercent: values[symbol] ?? 0, price: 100 };
}

async function getNewsForSymbols(symbols: string[]) {
  const token = process.env.FINNHUB_API_KEY;
  const to = todayKey();
  const from = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const rows = [];
  for (const symbol of symbols.length ? symbols : symbolsFallback) {
    if (!token) {
      rows.push(`${symbol}: fallback market desk notes focus on earnings, analyst commentary, and sector moves.`);
      continue;
    }
    const response = await fetch(`https://finnhub.io/api/v1/company-news?symbol=${symbol}&from=${from}&to=${to}&token=${token}`);
    const news = response.ok ? await response.json() : [];
    const headlines = (Array.isArray(news) ? news : []).slice(0, 3).map((item) => item.headline).join("; ");
    rows.push(`${symbol}: ${headlines || "No major company-specific headlines found."}`);
  }
  return rows.join("\n");
}

async function getEconomicCalendar() {
  const token = process.env.FINNHUB_API_KEY;
  if (!token) return "Watch for scheduled inflation, jobs, Fed speaker, and Treasury auction headlines if they appear today.";
  const today = todayKey();
  const response = await fetch(`https://finnhub.io/api/v1/calendar/economic?from=${today}&to=${today}&token=${token}`);
  if (!response.ok) return "Economic calendar unavailable.";
  const payload = await response.json();
  const events = ((payload.economicCalendar ?? []) as EconomicCalendarItem[])
    .slice(0, 6)
    .map((item) => `${item.event ?? "Economic event"} at ${item.time ?? "time TBD"}`);
  return events.length ? events.join("\n") : "No major US economic releases on the calendar.";
}

async function getEarnings(symbols: string[]) {
  const token = process.env.FINNHUB_API_KEY;
  if (!token) return symbols.slice(0, 5).map((symbol) => `${symbol}: no live earnings calendar without FINNHUB_API_KEY`).join("\n");
  const today = todayKey();
  const response = await fetch(`https://finnhub.io/api/v1/calendar/earnings?from=${today}&to=${today}&token=${token}`);
  if (!response.ok) return "Earnings calendar unavailable.";
  const payload = await response.json();
  const symbolSet = new Set(symbols);
  const rows = ((payload.earningsCalendar ?? []) as EarningsCalendarItem[])
    .filter((item) => item.symbol ? symbolSet.has(item.symbol) : false)
    .map((item) => `${item.symbol}: ${item.hour ?? "time TBD"} EPS estimate ${item.epsEstimate ?? "n/a"}`);
  return rows.length ? rows.join("\n") : "No earnings today for held or watched symbols.";
}

async function generateBriefing(input: BriefingInput) {
  const prompt = systemPrompt(input);
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return fallbackBriefing(input);
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "anthropic-version": "2023-06-01", "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify({
      model: FAST_MODEL,
      // Thinking counts toward the cap, so leave room beyond the briefing itself.
      max_tokens: 3000,
      output_config: { effort: "low" },
      system: prompt,
      messages: [{ role: "user", content: "Write today's briefing now." }],
    }),
  });
  if (!response.ok) return fallbackBriefing(input);
  const payload = await response.json();
  const text = Array.isArray(payload.content)
    ? payload.content.find((part: { type?: string; text?: string }) => part.type === "text")?.text
    : undefined;
  return text ?? fallbackBriefing(input);
}

function systemPrompt(input: BriefingInput) {
  return `You are writing a personalized morning briefing for ${input.firstName}, a paper trader, on ${input.date}.
Their portfolio:
${input.positions.map((p) => `${p.symbol}: ${p.qty} shares, $${p.marketValue.toFixed(2)}, P&L ${p.unrealizedPlPercent.toFixed(1)}%`).join("\n")}
Their watchlists:
${input.watchlists.map((w) => `${w.name}: ${w.symbols.join(", ")}`).join("\n") || "No watchlists yet"}
Overnight market data:
S&P 500 futures/proxy: ${input.common.indices.sp500.changePercent.toFixed(2)}%
Nasdaq futures/proxy: ${input.common.indices.nasdaq.changePercent.toFixed(2)}%
Dow futures/proxy: ${input.common.indices.dow.changePercent.toFixed(2)}%
Asian markets: ${input.common.asia}
European markets: ${input.common.europe}
News from last 24h relevant to holdings/watchlists:
${input.news}
Today's economic calendar:
${input.common.econCalendar}
Today's earnings (their symbols):
${input.earnings}

Write a 2-3 minute briefing that opens with a 1-sentence market read, covers specific positions and watchlist news, notes economic releases or earnings, and closes with "what to watch" with 2-3 specific items. Tone: thoughtful colleague, not finance-bro. Use markdown. Do NOT make price predictions or buy/sell recommendations.`;
}

function fallbackBriefing(input: BriefingInput) {
  const positions = input.positions.map((p) => `- **${p.symbol}**: ${p.qty} shares, ${p.unrealizedPlPercent.toFixed(1)}% unrealized P&L.`).join("\n");
  return `Markets look steady this morning, with SPY at ${input.common.indices.sp500.changePercent.toFixed(2)}%, QQQ at ${input.common.indices.nasdaq.changePercent.toFixed(2)}%, and DIA at ${input.common.indices.dow.changePercent.toFixed(2)}%.

## Your Positions
${positions || "- No open positions found, so today is more about watchlist awareness than portfolio risk."}

## Watchlist And Company News
${input.news}

## Calendar
${input.common.econCalendar}

## Earnings Today
${input.earnings}

## What To Watch
- **Position-specific headlines:** Check whether any of your held names are moving on earnings or analyst notes.
- **Macro timing:** Keep an eye on scheduled economic releases before placing paper trades.
- **Watchlist movers:** If a watched symbol gaps up or down, compare the move with actual news before reacting.

Paper trading only. This is information, not investment advice.`;
}

async function sendBriefingEmail(email: string | undefined, content: string, common: MarketContext) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = email || process.env.NOTIFICATION_TEST_EMAIL;
  if (!apiKey || !to) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM_EMAIL ?? "Vault <onboarding@resend.dev>",
      to,
      subject: `Your morning briefing - ${todayKey()}`,
      html: `<div style="background:#0A0A0A;color:#fff;font-family:Inter,Arial,sans-serif;padding:32px"><div style="max-width:680px;margin:0 auto"><p style="color:#00C805;text-transform:uppercase;letter-spacing:2px;font-size:12px">Vault morning briefing</p><h1>Your morning briefing</h1><div style="display:flex;gap:12px;margin:20px 0"><div>S&P ${common.indices.sp500.changePercent.toFixed(2)}%</div><div>Nasdaq ${common.indices.nasdaq.changePercent.toFixed(2)}%</div><div>Dow ${common.indices.dow.changePercent.toFixed(2)}%</div></div><div style="background:#1A1A1A;border:1px solid #2A2A2A;border-radius:8px;padding:20px;white-space:pre-wrap;color:#D1D5DB">${escapeHtml(content)}</div><p><a style="color:#00C805" href="${process.env.NEXT_PUBLIC_APP_URL ?? ""}/dashboard/briefing">View full briefing</a></p><p style="color:#9CA3AF;font-size:12px">Manage preferences in Vault. Paper trading only. Not investment advice.</p></div></div>`,
    }),
  });
}

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean).map((value) => value.toUpperCase())));
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
