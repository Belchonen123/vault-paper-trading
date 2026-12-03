import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const DEFAULT_USER_ID = "demo-user";

function createTitle(message: string) {
  const words = message
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .filter(Boolean)
    .slice(0, 8)
    .join(" ");

  return words || "New chat";
}

export const listConversations = query({
  args: {
    userId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const conversations = await ctx.db
      .query("assistantConversations")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId ?? DEFAULT_USER_ID))
      .collect();

    return conversations.sort((left, right) => right.updatedAt - left.updatedAt);
  },
});

export const getMessages = query({
  args: {
    conversationId: v.id("assistantConversations"),
  },
  handler: async (ctx, args) => {
    const messages = await ctx.db
      .query("assistantMessages")
      .withIndex("by_conversationId", (q) => q.eq("conversationId", args.conversationId))
      .collect();

    return messages.sort((left, right) => left.createdAt - right.createdAt);
  },
});

export const createConversation = mutation({
  args: {
    userId: v.optional(v.string()),
    firstMessage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    return await ctx.db.insert("assistantConversations", {
      userId: args.userId ?? DEFAULT_USER_ID,
      title: createTitle(args.firstMessage ?? ""),
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const addMessage = mutation({
  args: {
    conversationId: v.id("assistantConversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    toolCalls: v.optional(v.array(v.any())),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const conversation = await ctx.db.get(args.conversationId);

    if (!conversation) {
      throw new Error("Conversation not found.");
    }

    const messageId = await ctx.db.insert("assistantMessages", {
      conversationId: args.conversationId,
      role: args.role,
      content: args.content,
      createdAt: now,
      toolCalls: args.toolCalls,
    });

    const patch: { updatedAt: number; title?: string } = { updatedAt: now };
    if (args.role === "user" && conversation.title === "New chat") {
      patch.title = createTitle(args.content);
    }
    await ctx.db.patch(args.conversationId, patch);

    return messageId;
  },
});

export const deleteConversation = mutation({
  args: {
    conversationId: v.id("assistantConversations"),
  },
  handler: async (ctx, args) => {
    const messages = await ctx.db
      .query("assistantMessages")
      .withIndex("by_conversationId", (q) => q.eq("conversationId", args.conversationId))
      .collect();

    await Promise.all(messages.map((message) => ctx.db.delete(message._id)));
    await ctx.db.delete(args.conversationId);
  },
});

export const countUserMessagesSince = query({
  args: {
    userId: v.optional(v.string()),
    since: v.number(),
  },
  handler: async (ctx, args) => {
    const conversations = await ctx.db
      .query("assistantConversations")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId ?? DEFAULT_USER_ID))
      .collect();
    const conversationIds = new Set(conversations.map((conversation) => conversation._id));
    const counts = await Promise.all(
      conversations.map(async (conversation) => {
        const messages = await ctx.db
          .query("assistantMessages")
          .withIndex("by_conversationId", (q) => q.eq("conversationId", conversation._id))
          .collect();

        return messages.filter(
          (message) =>
            conversationIds.has(message.conversationId) &&
            message.role === "user" &&
            message.createdAt >= args.since,
        ).length;
      }),
    );

    return counts.reduce((total, count) => total + count, 0);
  },
});
