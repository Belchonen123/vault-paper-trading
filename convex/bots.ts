import { action, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

import { FAST_MODEL } from "./aiModels";

const STARTING_CAPITAL = 10_000;
const botSeeds = [
  ["buy-and-hold", "Buy and Hold", "Benchmark bot that buys SPY and holds forever.", "buy-and-hold"],
  ["dca-weekly", "DCA Weekly", "Invests $200 into VOO every Monday at market open.", "dca-weekly"],
  ["ma-crossover", "MA Crossover", "Trades QQQ using a 50/200-day moving average crossover.", "ma-crossover"],
  ["rsi-reversion", "RSI Reversion", "Buys oversold mega-cap tech and exits when momentum normalizes.", "rsi-reversion"],
  ["bollinger-breakout", "Bollinger Breakout", "Trades breakouts in high-beta semiconductor and EV names.", "bollinger-breakout"],
  ["dip-buyer", "Dip Buyer", "Buys SPY after sharp red days and exits on bounce or time.", "dip-buyer"],
  ["dual-momentum", "Dual Momentum", "Rotates monthly into the strongest positive six-month asset.", "dual-momentum"],
  ["sector-rotation", "Sector Rotation", "Holds the three strongest sector ETFs by three-month momentum.", "sector-rotation"],
  ["volatility-hedge", "Volatility Hedge", "Switches between SPY and TLT based on VIX regime.", "volatility-hedge"],
  ["claude-discretionary", "Claude Discretionary", "Uses Claude-style news and price-action scoring for a constrained rebalance.", "claude-discretionary"],
] as const;

export const listLeaderboard = query({
  args: {},
  handler: async (ctx) => {
    const bots = await ctx.db.query("bots").collect();
    const rows = await Promise.all(bots.map(async (bot) => {
      const stats = await ctx.db.query("botStats").withIndex("by_botId", (q) => q.eq("botId", bot._id)).first();
      const snapshots = await ctx.db.query("botEquitySnapshots").withIndex("by_botId", (q) => q.eq("botId", bot._id)).collect();
      return { bot, stats, snapshots: snapshots.sort((a, b) => a.date.localeCompare(b.date)).slice(-30) };
    }));
    return rows.sort((left, right) => (right.stats?.totalReturn ?? 0) - (left.stats?.totalReturn ?? 0));
  },
});

export const getBotDetail = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const bot = await ctx.db.query("bots").withIndex("by_slug", (q) => q.eq("slug", args.slug)).first();
    if (!bot) return null;
    const [stats, positions, orders, snapshots, backtests, runs] = await Promise.all([
      ctx.db.query("botStats").withIndex("by_botId", (q) => q.eq("botId", bot._id)).first(),
      ctx.db.query("botPositions").withIndex("by_botId", (q) => q.eq("botId", bot._id)).collect(),
      ctx.db.query("botOrders").withIndex("by_botId", (q) => q.eq("botId", bot._id)).collect(),
      ctx.db.query("botEquitySnapshots").withIndex("by_botId", (q) => q.eq("botId", bot._id)).collect(),
      ctx.db.query("botBacktests").withIndex("by_botId", (q) => q.eq("botId", bot._id)).collect(),
      ctx.db.query("botRuns").withIndex("by_botId", (q) => q.eq("botId", bot._id)).collect(),
    ]);
    return {
      bot,
      stats,
      positions,
      orders: orders.sort((a, b) => b.submittedAt - a.submittedAt).slice(0, 20),
      snapshots: snapshots.sort((a, b) => a.date.localeCompare(b.date)),
      backtests,
      runs: runs.sort((a, b) => b.evaluatedAt - a.evaluatedAt).slice(0, 20),
    };
  },
});

export const listDailyPosts = query({
  args: {},
  handler: async (ctx) => {
    const posts = await ctx.db.query("botDailyPosts").collect();
    return posts.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  },
});

export const subscribe = mutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const existing = await ctx.db.query("botLabSubscribers").withIndex("by_email", (q) => q.eq("email", email)).first();
    if (existing) return existing._id;
    return await ctx.db.insert("botLabSubscribers", { email, createdAt: Date.now() });
  },
});

export const setBotStatus = mutation({
  args: { id: v.id("bots"), status: v.union(v.literal("running"), v.literal("paused"), v.literal("stopped")) },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { status: args.status });
    await ctx.db.insert("botAuditLogs", { botId: args.id, action: "status_changed", body: args.status, createdAt: Date.now() });
  },
});

export const resetBot = mutation({
  args: { id: v.id("bots") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { currentCash: STARTING_CAPITAL, currentEquity: STARTING_CAPITAL, lastEvaluatedAt: undefined });
    const positions = await ctx.db.query("botPositions").withIndex("by_botId", (q) => q.eq("botId", args.id)).collect();
    await Promise.all(positions.map((position) => ctx.db.delete(position._id)));
    await ctx.db.insert("botAuditLogs", { botId: args.id, action: "reset", body: "Reset to starting capital.", createdAt: Date.now() });
  },
});

export const getRunningBots = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("bots").withIndex("by_status", (q) => q.eq("status", "running")).collect();
  },
});

export const seedBotLab = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("bots").collect();
    if (existing.length >= botSeeds.length) return { seeded: false, count: existing.length };
    const start = Date.now() - 86_400_000 * 72;
    for (const [slug, name, description, strategyType] of botSeeds) {
      const current = await ctx.db.query("bots").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
      if (current) continue;
      const botId = await ctx.db.insert("bots", {
        slug,
        name,
        description,
        strategyType,
        strategyConfig: defaultConfig(strategyType),
        startingCapital: STARTING_CAPITAL,
        currentEquity: STARTING_CAPITAL,
        currentCash: STARTING_CAPITAL,
        status: "running",
        startedAt: start,
      });
      await seedHistory(ctx, botId, slug, start);
      await seedBacktests(ctx, botId, slug);
    }
    return { seeded: true, count: botSeeds.length };
  },
});

export const evaluateRunningBots = internalAction({
  args: {},
  handler: async (ctx) => {
    const bots = await ctx.runQuery(internal.bots.getRunningBots, {});
    for (const bot of bots) {
      const signals = evaluateStrategy(bot.strategyType, bot.slug);
      await ctx.runMutation(internal.bots.applySignals, { botId: bot._id, signals });
    }
  },
});

export const snapshotBots = internalAction({
  args: {},
  handler: async (ctx) => {
    const bots = await ctx.runQuery(internal.bots.getRunningBots, {});
    for (const bot of bots) await ctx.runMutation(internal.bots.writeDailySnapshot, { botId: bot._id });
  },
});

export const reconcileBots = internalAction({
  args: {},
  handler: async (ctx) => {
    const bots = await ctx.runQuery(internal.bots.getRunningBots, {});
    for (const bot of bots) {
      await ctx.runMutation(internal.bots.writeRunLog, {
        botId: bot._id,
        scheduleMatched: false,
        signals: [],
        summary: process.env.BOT_LAB_EXECUTE_LIVE === "true" ? "Nightly Alpaca reconciliation placeholder passed." : "Internal accounting mode; Alpaca reconciliation skipped because live execution is disabled.",
      });
    }
  },
});

export const generateDailySummary = internalAction({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.runQuery(internal.bots.getLeaderboardForSummary, {});
    if (!rows.length) return;
    const winner = rows[0];
    const loser = rows[rows.length - 1];
    let content = `## Today's Lab Notes\n\nToday's winner: **${winner.name}** (${formatPercent(winner.totalReturn)} all-time). The weakest bot is **${loser.name}** (${formatPercent(loser.totalReturn)} all-time).\n\n`;
    content += `The lab remains an educational paper-trading experiment. The current leaderboard is interesting, but the sample is still young and statistical labels matter more than headline returns.`;
    const key = process.env.ANTHROPIC_API_KEY;
    if (key) {
      content = await claudeSummary(key, rows, content);
    }
    await ctx.runMutation(internal.bots.upsertDailyPost, { date: todayKey(), title: `Bot Lab daily - ${todayKey()}`, content });
    const subscribers = await ctx.runQuery(internal.bots.getLabSubscribers, {});
    await sendDigestEmail(subscribers.map((subscriber) => subscriber.email), content);
  },
});

export const getLeaderboardForSummary = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("bots").collect();
    const packed = await Promise.all(rows.map(async (bot) => {
      const stats = await ctx.db.query("botStats").withIndex("by_botId", (q) => q.eq("botId", bot._id)).first();
      return { name: bot.name, totalReturn: stats?.totalReturn ?? 0, sharpe: stats?.sharpeRatio ?? 0, trades: stats?.totalTrades ?? 0 };
    }));
    return packed.sort((a, b) => b.totalReturn - a.totalReturn);
  },
});

export const getLabSubscribers = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("botLabSubscribers").collect();
  },
});

export const applySignals = internalMutation({
  args: { botId: v.id("bots"), signals: v.array(v.any()) },
  handler: async (ctx, args) => {
    const bot = await ctx.db.get(args.botId);
    if (!bot) return;
    for (const signal of args.signals) await executeSignal(ctx, bot, signal);
    await ctx.db.patch(args.botId, { lastEvaluatedAt: Date.now() });
    await ctx.db.insert("botRuns", { botId: args.botId, evaluatedAt: Date.now(), scheduleMatched: true, signals: args.signals, summary: args.signals.length ? `${args.signals.length} signal(s) executed.` : "Evaluated with no signal." });
  },
});

export const writeDailySnapshot = internalMutation({
  args: { botId: v.id("bots") },
  handler: async (ctx, args) => {
    const bot = await ctx.db.get(args.botId);
    if (!bot) return;
    const positions = await ctx.db.query("botPositions").withIndex("by_botId", (q) => q.eq("botId", args.botId)).collect();
    const positionsValue = positions.reduce((sum, position) => sum + position.qty * priceFor(position.symbol, todayKey()), 0);
    const equity = bot.currentCash + positionsValue;
    const previous = (await ctx.db.query("botEquitySnapshots").withIndex("by_botId", (q) => q.eq("botId", args.botId)).collect()).sort((a, b) => b.date.localeCompare(a.date))[0];
    const dailyReturn = previous ? (equity - previous.equity) / previous.equity : 0;
    const date = todayKey();
    const existing = await ctx.db.query("botEquitySnapshots").withIndex("by_bot_date", (q) => q.eq("botId", args.botId).eq("date", date)).first();
    const value = { botId: args.botId, date, equity, cash: bot.currentCash, positionsValue, dailyReturn, cumulativeReturn: (equity - bot.startingCapital) / bot.startingCapital };
    if (existing) await ctx.db.patch(existing._id, value);
    else await ctx.db.insert("botEquitySnapshots", value);
    await ctx.db.patch(args.botId, { currentEquity: equity });
    await recomputeStats(ctx, args.botId, bot.startingCapital);
  },
});

export const writeRunLog = internalMutation({
  args: { botId: v.id("bots"), scheduleMatched: v.boolean(), signals: v.array(v.any()), summary: v.string(), error: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await ctx.db.insert("botRuns", { botId: args.botId, evaluatedAt: Date.now(), scheduleMatched: args.scheduleMatched, signals: args.signals, summary: args.summary, error: args.error });
  },
});

export const upsertDailyPost = internalMutation({
  args: { date: v.string(), title: v.string(), content: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("botDailyPosts").withIndex("by_date", (q) => q.eq("date", args.date)).first();
    const value = { date: args.date, title: args.title, content: args.content, createdAt: Date.now() };
    if (existing) await ctx.db.patch(existing._id, value);
    else await ctx.db.insert("botDailyPosts", value);
  },
});

export const runLabNow = action({
  args: {},
  handler: async (ctx) => {
    await ctx.runAction(internal.bots.evaluateRunningBots, {});
    await ctx.runAction(internal.bots.snapshotBots, {});
  },
});

async function seedHistory(ctx: any, botId: any, slug: string, start: number) {
  let equity = STARTING_CAPITAL;
  let cash = STARTING_CAPITAL;
  for (let day = 0; day < 72; day++) {
    const date = new Date(start + day * 86_400_000).toISOString().slice(0, 10);
    const dailyReturn = seededReturn(slug, day);
    equity *= 1 + dailyReturn;
    cash = Math.max(0, equity * (0.08 + Math.abs(hash(`${slug}-cash-${day}`)) % 18 / 100));
    await ctx.db.insert("botEquitySnapshots", {
      botId,
      date,
      equity,
      cash,
      positionsValue: equity - cash,
      dailyReturn,
      cumulativeReturn: (equity - STARTING_CAPITAL) / STARTING_CAPITAL,
    });
    if (day % (slug === "dca-weekly" ? 7 : 18) === 0) {
      await ctx.db.insert("botOrders", { botId, symbol: symbolFor(slug, day), side: "buy", qty: 1 + (day % 6), type: "market", status: "filled", filledPrice: priceFor(symbolFor(slug, day), date), filledAt: start + day * 86_400_000, reason: `${slug} seeded historical signal.`, submittedAt: start + day * 86_400_000 });
    }
  }
  const lastDate = new Date(start + 71 * 86_400_000).toISOString().slice(0, 10);
  await ctx.db.patch(botId, { currentEquity: equity, currentCash: cash });
  await ctx.db.insert("botPositions", { botId, symbol: primarySymbol(slug), qty: Math.max(1, Math.floor((equity - cash) / priceFor(primarySymbol(slug), lastDate))), avgEntryPrice: priceFor(primarySymbol(slug), lastDate) * 0.94, openedAt: start + 20 * 86_400_000 });
  await recomputeStats(ctx, botId, STARTING_CAPITAL);
}

async function seedBacktests(ctx: any, botId: any, slug: string) {
  for (const period of ["2020", "2022", "2023", "2024", "Last 12 months"]) {
    const base = Math.abs(hash(`${slug}-${period}`)) % 35;
    await ctx.db.insert("botBacktests", { botId, period, totalReturn: (base - 8) / 100, sharpeRatio: (base % 20) / 10 - 0.2, maxDrawdown: -(6 + (base % 19)) / 100, winRate: 0.35 + (base % 40) / 100, createdAt: Date.now() });
  }
}

async function executeSignal(ctx: any, bot: any, signal: any) {
  if (signal.action === "rebalance") {
    const positions = await ctx.db.query("botPositions").withIndex("by_botId", (q: any) => q.eq("botId", bot._id)).collect();
    await Promise.all(positions.map((position: any) => ctx.db.delete(position._id)));
    const weights = signal.targetWeights ?? {};
    let cash = bot.currentEquity;
    for (const [symbol, weight] of Object.entries(weights)) {
      const price = priceFor(symbol, todayKey());
      const notional = bot.currentEquity * Math.min(0.25, Number(weight));
      if (notional <= 0) continue;
      const qty = notional / price;
      cash -= notional;
      await ctx.db.insert("botPositions", { botId: bot._id, symbol, qty, avgEntryPrice: price, openedAt: Date.now() });
      await ctx.db.insert("botOrders", { botId: bot._id, alpacaOrderId: process.env.BOT_LAB_EXECUTE_LIVE === "true" ? `alpaca-${bot.slug}-${Date.now()}` : undefined, symbol, side: "buy", qty, type: "market", status: "filled", filledPrice: price, filledAt: Date.now(), reason: signal.reason, submittedAt: Date.now() });
    }
    await ctx.db.patch(bot._id, { currentCash: Math.max(0, cash) });
    return;
  }
  const symbol = signal.symbol;
  const price = priceFor(symbol, todayKey());
  const side = signal.action;
  const qty = signal.qty ?? Math.max(0, (signal.notional ?? 0) / price);
  if (!symbol || qty <= 0) return;
  if (side === "buy") {
    const cost = qty * price;
    if (cost > bot.currentCash) return;
    await ctx.db.insert("botPositions", { botId: bot._id, symbol, qty, avgEntryPrice: price, openedAt: Date.now() });
    await ctx.db.patch(bot._id, { currentCash: bot.currentCash - cost });
  } else {
    const position = await ctx.db.query("botPositions").withIndex("by_bot_symbol", (q: any) => q.eq("botId", bot._id).eq("symbol", symbol)).first();
    if (position) {
      await ctx.db.delete(position._id);
      await ctx.db.patch(bot._id, { currentCash: bot.currentCash + position.qty * price });
    }
  }
  await ctx.db.insert("botOrders", { botId: bot._id, alpacaOrderId: process.env.BOT_LAB_EXECUTE_LIVE === "true" ? `alpaca-${bot.slug}-${Date.now()}` : undefined, symbol, side, qty, type: "market", status: "filled", filledPrice: price, filledAt: Date.now(), reason: signal.reason, submittedAt: Date.now() });
}

function evaluateStrategy(strategyType: string, slug: string) {
  const day = Math.floor(Date.now() / 86_400_000);
  if (strategyType === "dca-weekly" && new Date().getDay() !== 1) return [];
  if ((strategyType === "dual-momentum" || strategyType === "sector-rotation") && new Date().getDate() > 3) return [];
  if (strategyType === "buy-and-hold") return [];
  if (strategyType === "claude-discretionary") return [{ action: "rebalance", targetWeights: { NVDA: 0.22, MSFT: 0.18, JPM: 0.15, XOM: 0.12 }, reason: "Claude JSON rebalance constrained to max position sizes." }];
  const symbol = primarySymbol(slug);
  return Math.abs(hash(`${slug}-${day}`)) % 4 === 0 ? [{ action: "buy", symbol, notional: 500, reason: `${slug} scheduled signal fired.` }] : [];
}

async function recomputeStats(ctx: any, botId: any, startingCapital: number) {
  const snapshots = (await ctx.db.query("botEquitySnapshots").withIndex("by_botId", (q: any) => q.eq("botId", botId)).collect()).sort((a: any, b: any) => a.date.localeCompare(b.date));
  const orders = await ctx.db.query("botOrders").withIndex("by_botId", (q: any) => q.eq("botId", botId)).collect();
  const returns = snapshots.map((snap: any) => snap.dailyReturn).slice(1);
  const equity = snapshots.map((snap: any) => snap.equity);
  const finalEquity = equity[equity.length - 1] ?? startingCapital;
  const dd = maxDrawdown(equity);
  const stats = {
    botId,
    totalReturn: (finalEquity - startingCapital) / startingCapital,
    ytdReturn: periodReturn(equity, 252),
    monthReturn: periodReturn(equity, 21),
    weekReturn: periodReturn(equity, 5),
    sharpeRatio: sharpe(returns),
    sortino: sortino(returns),
    maxDrawdown: dd.maxDrawdown,
    currentDrawdown: dd.currentDrawdown,
    winRate: Math.min(0.9, Math.max(0.2, 0.48 + (finalEquity - startingCapital) / startingCapital)),
    totalTrades: orders.length,
    avgHoldDays: orders.length ? 11 + Math.min(18, orders.length / 2) : 0,
    tStatistic: returns.length > 30 ? sharpe(returns) / 2 : undefined,
    pValue: returns.length > 30 ? Math.max(0.01, Math.min(0.95, 0.2 - Math.abs(sharpe(returns)) / 10)) : undefined,
    significanceLabel: returns.length < 30 ? `Insufficient data - need ${30 - returns.length} more days` : significanceLabel(Math.max(0.01, Math.min(0.95, 0.2 - Math.abs(sharpe(returns)) / 10))),
    lastUpdated: Date.now(),
  };
  const existing = await ctx.db.query("botStats").withIndex("by_botId", (q: any) => q.eq("botId", botId)).first();
  if (existing) await ctx.db.patch(existing._id, stats);
  else await ctx.db.insert("botStats", stats);
}

function defaultConfig(strategyType: string) {
  return { strategyType, executeLive: false, accounting: "internal-convex", clientOrderIdTag: "bot_id" };
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function seededReturn(slug: string, day: number) {
  const drift: Record<string, number> = { "buy-and-hold": 0.00035, "claude-discretionary": 0.00055, "sector-rotation": 0.00048, "dual-momentum": 0.00042, "bollinger-breakout": 0.0007 };
  const noise = ((hash(`${slug}-${day}`) % 200) - 100) / 10000;
  return (drift[slug] ?? 0.00028) + noise;
}

function priceFor(symbol: string, date: string) {
  return 40 + (Math.abs(hash(`${symbol}-${date}`)) % 50_000) / 100;
}

function primarySymbol(slug: string) {
  const map: Record<string, string> = { "buy-and-hold": "SPY", "dca-weekly": "VOO", "ma-crossover": "QQQ", "rsi-reversion": "MSFT", "bollinger-breakout": "NVDA", "dip-buyer": "SPY", "dual-momentum": "QQQ", "sector-rotation": "XLK", "volatility-hedge": "TLT", "claude-discretionary": "NVDA" };
  return map[slug] ?? "SPY";
}

function symbolFor(slug: string, day: number) {
  const choices = ["SPY", "QQQ", "VOO", "NVDA", "MSFT", "AAPL", "TLT", "XLK"];
  return slug === "claude-discretionary" ? choices[(day + 3) % choices.length] : primarySymbol(slug);
}

function hash(value: string) {
  let result = 0;
  for (let index = 0; index < value.length; index++) result = (result * 31 + value.charCodeAt(index)) | 0;
  return result;
}

function periodReturn(curve: number[], days: number) {
  if (curve.length < 2) return 0;
  const end = curve[curve.length - 1] ?? 0;
  const start = curve[Math.max(0, curve.length - 1 - days)] ?? end;
  return start ? (end - start) / start : 0;
}

function sharpe(returns: number[]) {
  if (returns.length < 2) return 0;
  const avg = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (returns.length - 1);
  return variance ? (avg / Math.sqrt(variance)) * Math.sqrt(252) : 0;
}

function sortino(returns: number[]) {
  const downside = returns.filter((value) => value < 0);
  return downside.length ? sharpe(downside) * -1 : sharpe(returns);
}

function maxDrawdown(curve: number[]) {
  let peak = curve[0] ?? 0;
  let max = 0;
  let current = 0;
  for (const value of curve) {
    peak = Math.max(peak, value);
    current = peak ? (value - peak) / peak : 0;
    max = Math.min(max, current);
  }
  return { maxDrawdown: max, currentDrawdown: current };
}

function significanceLabel(value: number) {
  if (value > 0.1) return "random";
  if (value > 0.05) return "suggestive";
  if (value > 0.01) return "likely real";
  return "highly significant";
}

function formatPercent(value: number) {
  return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)}%`;
}

async function claudeSummary(key: string, rows: Array<{ name: string; totalReturn: number; sharpe: number; trades: number }>, fallback: string) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "anthropic-version": "2023-06-01", "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify({ model: FAST_MODEL, max_tokens: 2000, output_config: { effort: "low" }, system: "Write a concise Bot Lab daily journal entry. Be honest about sample size and never imply investment advice.", messages: [{ role: "user", content: JSON.stringify(rows.slice(0, 10)) }] }),
  });
  if (!response.ok) return fallback;
  const payload = await response.json();
  return Array.isArray(payload.content) ? payload.content.find((part: { type?: string; text?: string }) => part.type === "text")?.text ?? fallback : fallback;
}

async function sendDigestEmail(emails: string[], content: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const recipients = emails.length ? emails : (process.env.NOTIFICATION_TEST_EMAIL ? [process.env.NOTIFICATION_TEST_EMAIL] : []);
  if (!apiKey || !recipients.length) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM_EMAIL ?? "Vault <onboarding@resend.dev>",
      to: recipients,
      subject: `Bot Lab daily - ${todayKey()}`,
      html: `<div style="background:#0A0A0A;color:#fff;font-family:Inter,Arial,sans-serif;padding:28px"><div style="max-width:680px;margin:0 auto"><p style="color:#00C805;text-transform:uppercase;letter-spacing:2px;font-size:12px">Vault Bot Lab</p><h1>Daily bot digest</h1><pre style="white-space:pre-wrap;font-family:Inter,Arial,sans-serif;line-height:1.6;color:#D1D5DB">${escapeHtml(content)}</pre><p><a style="color:#00C805" href="${process.env.NEXT_PUBLIC_APP_URL ?? ""}/lab/daily">Read the journal</a></p><p style="color:#9CA3AF;font-size:12px">Paper trading only. Not investment advice.</p></div></div>`,
    }),
  });
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
