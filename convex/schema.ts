import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  watchlist: defineTable({
    symbol: v.string(),
    name: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_symbol", ["symbol"]),
  watchlists: defineTable({
    userId: v.string(),
    name: v.string(),
    order: v.number(),
    createdAt: v.number(),
  }).index("by_userId", ["userId"]),
  watchlistItems: defineTable({
    watchlistId: v.id("watchlists"),
    symbol: v.string(),
    order: v.number(),
    addedAt: v.number(),
  })
    .index("by_watchlistId", ["watchlistId"])
    .index("by_watchlist_symbol", ["watchlistId", "symbol"]),
  assistantConversations: defineTable({
    userId: v.string(),
    title: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),
  assistantMessages: defineTable({
    conversationId: v.id("assistantConversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    createdAt: v.number(),
    toolCalls: v.optional(v.array(v.any())),
  }).index("by_conversationId", ["conversationId"]),
  priceAlerts: defineTable({
    userId: v.string(),
    symbol: v.string(),
    condition: v.union(v.literal("above"), v.literal("below"), v.literal("change_percent")),
    value: v.number(),
    triggered: v.boolean(),
    createdAt: v.number(),
    triggeredAt: v.optional(v.number()),
  })
    .index("by_userId", ["userId"])
    .index("by_user_symbol", ["userId", "symbol"])
    .index("by_triggered", ["triggered"]),
  notifications: defineTable({
    userId: v.string(),
    type: v.string(),
    title: v.string(),
    body: v.string(),
    link: v.optional(v.string()),
    read: v.boolean(),
    createdAt: v.number(),
  }).index("by_userId", ["userId"]),
  notificationPreferences: defineTable({
    userId: v.string(),
    emailEnabled: v.boolean(),
    pushEnabled: v.boolean(),
    alertTypes: v.array(v.string()),
    emailAddress: v.optional(v.string()),
  }).index("by_userId", ["userId"]),
  adminUsageEvents: defineTable({
    userId: v.string(),
    event: v.string(),
    properties: v.optional(v.any()),
    createdAt: v.number(),
  })
    .index("by_event", ["event"])
    .index("by_userId", ["userId"])
    .index("by_createdAt", ["createdAt"]),
  dailyCostSnapshots: defineTable({
    date: v.string(),
    anthropicUsd: v.number(),
    vercelUsd: v.number(),
    convexUsd: v.number(),
    resendUsd: v.number(),
    totalUsd: v.number(),
    createdAt: v.number(),
  }).index("by_date", ["date"]),
  syntheticMonitorRuns: defineTable({
    status: v.union(v.literal("ok"), v.literal("failed")),
    target: v.string(),
    durationMs: v.number(),
    statusCode: v.optional(v.number()),
    error: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_createdAt", ["createdAt"]),
  incidents: defineTable({
    title: v.string(),
    body: v.string(),
    status: v.union(v.literal("open"), v.literal("resolved")),
    createdAt: v.number(),
    resolvedAt: v.optional(v.number()),
  }).index("by_status", ["status"]),
  barsCache: defineTable({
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
    createdAt: v.number(),
  }).index("by_cacheKey", ["cacheKey"]),
  savedStrategies: defineTable({
    userId: v.string(),
    name: v.string(),
    strategyType: v.string(),
    params: v.any(),
    symbol: v.string(),
    initialCapital: v.number(),
    createdAt: v.number(),
  }).index("by_userId", ["userId"]),
  automations: defineTable({
    userId: v.string(),
    name: v.string(),
    status: v.union(v.literal("active"), v.literal("paused")),
    trigger: v.any(),
    conditions: v.any(),
    actions: v.any(),
    dailyOrderLimit: v.number(),
    maxOrderNotional: v.number(),
    public: v.boolean(),
    lastRun: v.optional(v.number()),
    runCount: v.number(),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_status", ["status"])
    .index("by_public", ["public"]),
  automationRuns: defineTable({
    automationId: v.id("automations"),
    triggeredAt: v.number(),
    conditionsMet: v.boolean(),
    actionResult: v.optional(v.any()),
    error: v.optional(v.string()),
  }).index("by_automationId", ["automationId"]),
  briefings: defineTable({
    userId: v.string(),
    date: v.string(),
    content: v.string(),
    generatedAt: v.number(),
    opened: v.boolean(),
  })
    .index("by_userId", ["userId"])
    .index("by_user_date", ["userId", "date"]),
  briefingPreferences: defineTable({
    userId: v.string(),
    enabled: v.boolean(),
    deliveryTime: v.string(),
    channels: v.array(v.string()),
    emailAddress: v.optional(v.string()),
    voice: v.optional(v.string()),
    smartTriggers: v.optional(v.array(v.string())),
  }).index("by_userId", ["userId"]),
  bots: defineTable({
    slug: v.string(),
    name: v.string(),
    description: v.string(),
    strategyType: v.string(),
    strategyConfig: v.any(),
    startingCapital: v.number(),
    currentEquity: v.number(),
    currentCash: v.number(),
    status: v.union(v.literal("running"), v.literal("paused"), v.literal("stopped")),
    startedAt: v.number(),
    lastEvaluatedAt: v.optional(v.number()),
  })
    .index("by_slug", ["slug"])
    .index("by_status", ["status"]),
  botPositions: defineTable({
    botId: v.id("bots"),
    symbol: v.string(),
    qty: v.number(),
    avgEntryPrice: v.number(),
    openedAt: v.number(),
  })
    .index("by_botId", ["botId"])
    .index("by_bot_symbol", ["botId", "symbol"]),
  botOrders: defineTable({
    botId: v.id("bots"),
    alpacaOrderId: v.optional(v.string()),
    symbol: v.string(),
    side: v.union(v.literal("buy"), v.literal("sell")),
    qty: v.number(),
    type: v.string(),
    limitPrice: v.optional(v.number()),
    status: v.string(),
    filledPrice: v.optional(v.number()),
    filledAt: v.optional(v.number()),
    reason: v.string(),
    submittedAt: v.number(),
  }).index("by_botId", ["botId"]),
  botEquitySnapshots: defineTable({
    botId: v.id("bots"),
    date: v.string(),
    equity: v.number(),
    cash: v.number(),
    positionsValue: v.number(),
    dailyReturn: v.number(),
    cumulativeReturn: v.number(),
  })
    .index("by_botId", ["botId"])
    .index("by_bot_date", ["botId", "date"]),
  botStats: defineTable({
    botId: v.id("bots"),
    totalReturn: v.number(),
    ytdReturn: v.number(),
    monthReturn: v.number(),
    weekReturn: v.number(),
    sharpeRatio: v.number(),
    sortino: v.number(),
    maxDrawdown: v.number(),
    currentDrawdown: v.number(),
    winRate: v.number(),
    totalTrades: v.number(),
    avgHoldDays: v.number(),
    tStatistic: v.optional(v.number()),
    pValue: v.optional(v.number()),
    significanceLabel: v.string(),
    lastUpdated: v.number(),
  }).index("by_botId", ["botId"]),
  botRuns: defineTable({
    botId: v.id("bots"),
    evaluatedAt: v.number(),
    scheduleMatched: v.boolean(),
    signals: v.array(v.any()),
    summary: v.string(),
    error: v.optional(v.string()),
  }).index("by_botId", ["botId"]),
  botBacktests: defineTable({
    botId: v.id("bots"),
    period: v.string(),
    totalReturn: v.number(),
    sharpeRatio: v.number(),
    maxDrawdown: v.number(),
    winRate: v.number(),
    createdAt: v.number(),
  }).index("by_botId", ["botId"]),
  botDailyPosts: defineTable({
    date: v.string(),
    title: v.string(),
    content: v.string(),
    createdAt: v.number(),
  }).index("by_date", ["date"]),
  botLabSubscribers: defineTable({
    email: v.string(),
    createdAt: v.number(),
  }).index("by_email", ["email"]),
  botAuditLogs: defineTable({
    botId: v.optional(v.id("bots")),
    action: v.string(),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_botId", ["botId"]),
});
