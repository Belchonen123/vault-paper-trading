import Anthropic from "@anthropic-ai/sdk";
import { ConvexHttpClient } from "convex/browser";
import { NextResponse } from "next/server";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ASSISTANT_MODEL, CHAT_MAX_TOKENS, FAST_MODEL, REFUSAL_MESSAGE } from "@/lib/ai/models";
import { buildAssistantContext } from "@/lib/assistant-context";
import { logServerError } from "@/lib/logger";
import { recordAdminUsageEvent } from "@/lib/observability/admin-events";
import { trackServerEvent } from "@/lib/observability/events";
import { checkRateLimit, clientAddress } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

const DEFAULT_USER_ID = "demo-user";
const maxMessageCharacters = 4000;
const maxContextMessages = 20;
const maxInputCharacters = 24_000;

type AssistantChatBody = {
  conversationId?: string;
  message?: string;
  history?: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
  costSensitive?: boolean;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as AssistantChatBody;
  const message = body.message?.trim();

  if (!message) {
    return NextResponse.json({ message: "Message is required." }, { status: 400 });
  }

  if (message.length > maxMessageCharacters) {
    return NextResponse.json(
      { message: `Keep each message under ${maxMessageCharacters.toLocaleString("en-US")} characters.` },
      { status: 400 },
    );
  }

  const rateLimit = checkRateLimit(`assistant:${clientAddress(request)}`, 10, 60_000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { message: "You're sending messages quickly. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  const context = await buildAssistantContext(DEFAULT_USER_ID, "Trader");

  if (context.quota.remaining <= 0) {
    return NextResponse.json(
      { message: "Daily assistant limit reached. Try again tomorrow.", quota: context.quota },
      { status: 429 },
    );
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { message: "Claude is not configured. Add ANTHROPIC_API_KEY to enable the assistant." },
      { status: 503 },
    );
  }

  const encoder = new TextEncoder();
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const model = shouldUseHaiku(message, body.costSensitive) ? FAST_MODEL : ASSISTANT_MODEL;
  const messages = prepareMessages(body.history ?? [], message);
  const conversationId = await persistUserMessage(body.conversationId, message);
  await Promise.all([
    trackServerEvent("assistant_message_sent", DEFAULT_USER_ID, { model }),
    recordAdminUsageEvent(DEFAULT_USER_ID, "assistant_message_sent", { model }),
  ]);

  const stream = new ReadableStream({
    async start(controller) {
      let assistantText = "";

      function send(event: string, data: unknown) {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      }

      send("quota", context.quota);
      if (conversationId) {
        send("conversation", { conversationId });
      }

      try {
        await streamClaude({
          anthropic,
          model,
          system: context.systemPrompt,
          messages,
          onText: (text) => {
            assistantText += text;
            send("chunk", { text });
          },
        });

        if (conversationId && assistantText.trim()) {
          await addAssistantMessage(conversationId, assistantText);
        }

        send("done", { ok: true });
      } catch (error) {
        if (model !== FAST_MODEL && !assistantText) {
          try {
            await streamClaude({
              anthropic,
              model: FAST_MODEL,
              system: context.systemPrompt,
              messages,
              onText: (text) => {
                assistantText += text;
                send("chunk", { text });
              },
            });

            if (conversationId && assistantText.trim()) {
              await addAssistantMessage(conversationId, assistantText);
            }
            send("done", { ok: true, fallback: true });
            return;
          } catch (fallbackError) {
            logServerError(fallbackError, { route: "/api/assistant/chat", action: "fallback" });
          }
        }

        logServerError(error, { route: "/api/assistant/chat", action: "stream" });
        send("error", { message: mapAssistantError(error) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

async function streamClaude({
  anthropic,
  model,
  system,
  messages,
  onText,
}: {
  anthropic: Anthropic;
  model: string;
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  onText: (text: string) => void;
}) {
  const stream = await anthropic.messages.create({
    model,
    max_tokens: CHAT_MAX_TOKENS,
    // Chat answers are short; low effort keeps the first words quick.
    output_config: { effort: "low" },
    system,
    messages,
    stream: true,
  });
  let wroteText = false;

  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      wroteText = true;
      onText(event.delta.text);
    }

    // The model can decline a request; say so instead of ending in silence.
    if (event.type === "message_delta" && event.delta.stop_reason === "refusal" && !wroteText) {
      onText(REFUSAL_MESSAGE);
    }
  }
}

function prepareMessages(history: NonNullable<AssistantChatBody["history"]>, message: string) {
  const clippedHistory = history
    .slice(-maxContextMessages)
    .filter((item) => (item.role === "user" || item.role === "assistant") && typeof item.content === "string" && item.content.trim())
    .map((item) => ({
      role: item.role,
      content: item.content.slice(0, 4000),
    }));
  const next = [...clippedHistory, { role: "user" as const, content: message }];
  let total = next.reduce((sum, item) => sum + item.content.length, 0);

  while (total > maxInputCharacters && next.length > 1) {
    next.shift();
    total = next.reduce((sum, item) => sum + item.content.length, 0);
  }

  return next;
}

function shouldUseHaiku(message: string, costSensitive?: boolean) {
  const normalized = message.toLowerCase();
  return Boolean(costSensitive) || normalized.includes("quick") || normalized.length < 80;
}

async function addAssistantMessage(conversationId: string, content: string) {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) return;

  const client = new ConvexHttpClient(url);
  await client.mutation(api.assistant.addMessage, {
    conversationId: conversationId as Id<"assistantConversations">,
    role: "assistant",
    content,
  });
}

async function persistUserMessage(conversationId: string | undefined, content: string) {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) return conversationId;

  const client = new ConvexHttpClient(url);
  let id = conversationId as Id<"assistantConversations"> | undefined;

  try {
    if (!id) {
      id = await client.mutation(api.assistant.createConversation, {
        userId: DEFAULT_USER_ID,
        firstMessage: content,
      });
    }

    await client.mutation(api.assistant.addMessage, {
      conversationId: id,
      role: "user",
      content,
    });
  } catch (error) {
    logServerError(error, { route: "/api/assistant/chat", action: "persist-user-message" });
  }

  return id;
}

function mapAssistantError(error: unknown) {
  const status = typeof error === "object" && error && "status" in error ? Number((error as { status?: unknown }).status) : 0;
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (status === 429 || message.includes("rate")) {
    return "Claude is rate limited right now. Give it a moment and try again.";
  }

  if (message.includes("context")) {
    return "This chat is getting long. Start a new chat or ask a narrower question.";
  }

  return "Claude is temporarily unavailable. Your chat is saved; try again shortly.";
}
