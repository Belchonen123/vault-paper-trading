import { action, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

const DEFAULT_USER_ID = "demo-user";

export const listAutomations = query({
  args: { userId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const automations = await ctx.db.query("automations").withIndex("by_userId", (q) => q.eq("userId", args.userId ?? DEFAULT_USER_ID)).collect();
    return automations.sort((left, right) => right.createdAt - left.createdAt);
  },
});

export const getAutomation = query({
  args: { id: v.id("automations") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const getPublicAutomation = query({
  args: { id: v.id("automations") },
  handler: async (ctx, args) => {
    const automation = await ctx.db.get(args.id);
    return automation?.public ? automation : null;
  },
});

export const listPublicAutomations = query({
  args: {},
  handler: async (ctx) => {
    const automations = await ctx.db.query("automations").withIndex("by_public", (q) => q.eq("public", true)).collect();
    return automations.sort((left, right) => right.runCount - left.runCount).slice(0, 20);
  },
});

export const listRuns = query({
  args: { automationId: v.id("automations") },
  handler: async (ctx, args) => {
    const runs = await ctx.db.query("automationRuns").withIndex("by_automationId", (q) => q.eq("automationId", args.automationId)).collect();
    return runs.sort((left, right) => right.triggeredAt - left.triggeredAt).slice(0, 30);
  },
});

export const upsertAutomation = mutation({
  args: {
    id: v.optional(v.id("automations")),
    userId: v.optional(v.string()),
    name: v.string(),
    status: v.union(v.literal("active"), v.literal("paused")),
    trigger: v.any(),
    conditions: v.any(),
    actions: v.any(),
    dailyOrderLimit: v.number(),
    maxOrderNotional: v.number(),
    public: v.boolean(),
  },
  handler: async (ctx, args) => {
    const value = {
      userId: args.userId ?? DEFAULT_USER_ID,
      name: args.name,
      status: args.status,
      trigger: args.trigger,
      conditions: args.conditions,
      actions: args.actions,
      dailyOrderLimit: args.dailyOrderLimit,
      maxOrderNotional: args.maxOrderNotional,
      public: args.public,
    };

    if (args.id) {
      await ctx.db.patch(args.id, value);
      return args.id;
    }

    return await ctx.db.insert("automations", {
      ...value,
      runCount: 0,
      createdAt: Date.now(),
    });
  },
});

export const setAutomationStatus = mutation({
  args: { id: v.id("automations"), status: v.union(v.literal("active"), v.literal("paused")) },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { status: args.status });
  },
});

export const deleteAutomation = mutation({
  args: { id: v.id("automations") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

export const pauseAll = mutation({
  args: { userId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const automations = await ctx.db.query("automations").withIndex("by_userId", (q) => q.eq("userId", args.userId ?? DEFAULT_USER_ID)).collect();
    await Promise.all(automations.map((automation) => ctx.db.patch(automation._id, { status: "paused" })));
    return { paused: automations.length };
  },
});

export const forkAutomation = mutation({
  args: { id: v.id("automations"), userId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const automation = await ctx.db.get(args.id);
    if (!automation || !automation.public) throw new Error("Automation is not public.");
    return await ctx.db.insert("automations", {
      userId: args.userId ?? DEFAULT_USER_ID,
      name: `${automation.name} copy`,
      status: "paused",
      trigger: automation.trigger,
      conditions: automation.conditions,
      actions: automation.actions,
      dailyOrderLimit: automation.dailyOrderLimit,
      maxOrderNotional: automation.maxOrderNotional,
      public: false,
      runCount: 0,
      createdAt: Date.now(),
    });
  },
});

export const getActiveAutomations = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("automations").withIndex("by_status", (q) => q.eq("status", "active")).collect();
  },
});

export const logRun = internalMutation({
  args: {
    automationId: v.id("automations"),
    conditionsMet: v.boolean(),
    actionResult: v.optional(v.any()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const automation = await ctx.db.get(args.automationId);
    if (automation) {
      await ctx.db.patch(args.automationId, {
        lastRun: Date.now(),
        runCount: automation.runCount + 1,
      });
    }

    return await ctx.db.insert("automationRuns", {
      automationId: args.automationId,
      triggeredAt: Date.now(),
      conditionsMet: args.conditionsMet,
      actionResult: args.actionResult,
      error: args.error,
    });
  },
});

export const recordManualRun = mutation({
  args: {
    automationId: v.id("automations"),
    conditionsMet: v.boolean(),
    actionResult: v.optional(v.any()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const automation = await ctx.db.get(args.automationId);
    if (automation) {
      await ctx.db.patch(args.automationId, {
        lastRun: Date.now(),
        runCount: automation.runCount + 1,
      });
    }

    return await ctx.db.insert("automationRuns", {
      automationId: args.automationId,
      triggeredAt: Date.now(),
      conditionsMet: args.conditionsMet,
      actionResult: args.actionResult,
      error: args.error,
    });
  },
});

export const evaluateActiveAutomations = internalAction({
  args: {},
  handler: async (ctx) => {
    const automations = await ctx.runQuery(internal.automations.getActiveAutomations, {});
    for (const automation of automations) {
      await ctx.runMutation(internal.automations.logRun, {
        automationId: automation._id,
        conditionsMet: false,
        actionResult: {
          summary: "Scheduled evaluator checked this automation. Use Test with current market for detailed simulation in v1.",
        },
      });
    }
  },
});

export const runEvaluatorNow = action({
  args: {},
  handler: async (ctx) => {
    await ctx.runAction(internal.automations.evaluateActiveAutomations, {});
  },
});
