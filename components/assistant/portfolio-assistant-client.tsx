"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import { useMutation, useQuery } from "convex/react";
import { Menu, Plus, Send, Square, Trash2 } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const userId = "demo-user";
const suggestions = [
  "What's my portfolio doing today?",
  "Am I too concentrated in any sector?",
  "What were my best and worst trades this month?",
  "Explain my biggest position to me",
];

type ChatMessage = {
  _id?: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
};

type Quota = {
  used: number;
  remaining: number;
  limit: number;
};

export function PortfolioAssistantClient() {
  const conversations = useQuery(api.assistant.listConversations, { userId });
  const createConversation = useMutation(api.assistant.createConversation);
  const deleteConversation = useMutation(api.assistant.deleteConversation);
  const [activeConversationId, setActiveConversationId] = useState<Id<"assistantConversations"> | null>(null);
  const convexMessages = useQuery(
    api.assistant.getMessages,
    activeConversationId ? { conversationId: activeConversationId } : "skip",
  );
  const [optimisticMessages, setOptimisticMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [quota, setQuota] = useState<Quota>({ used: 0, remaining: 50, limit: 50 });
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messages = useMemo(() => {
    const saved = (convexMessages ?? []) as ChatMessage[];
    const merged = [...saved, ...optimisticMessages.filter((message) => !message._id)];
    return merged.sort((left, right) => left.createdAt - right.createdAt);
  }, [convexMessages, optimisticMessages]);
  const contextUsage = Math.min(1, messages.reduce((sum, message) => sum + message.content.length, 0) / 24_000);

  useEffect(() => {
    if (!activeConversationId && conversations && conversations.length > 0) {
      setActiveConversationId(conversations[0]._id);
    }
  }, [activeConversationId, conversations]);

  useEffect(() => {
    async function loadQuota() {
      const response = await fetch("/api/assistant/quota", { cache: "no-store" });
      if (response.ok) {
        setQuota(await response.json());
      }
    }

    void loadQuota();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streamingText]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 144)}px`;
  }, [draft]);

  const submitMessage = useCallback(async (content: string) => {
    const text = content.trim();
    if (!text || isStreaming) return;

    setDraft("");
    setStreamingText("");
    setIsStreaming(true);

    let conversationId = activeConversationId;
    if (!conversationId) {
      conversationId = await createConversation({ userId, firstMessage: text });
      setActiveConversationId(conversationId);
    }

    const localUserMessage: ChatMessage = {
      role: "user",
      content: text,
      createdAt: Date.now(),
    };
    setOptimisticMessages((current) => [...current, localUserMessage]);

    const controller = new AbortController();
    abortRef.current = controller;
    let clearStreamingText = true;

    try {
      const history = messages
        .slice(-20)
        .map((message) => ({ role: message.role, content: message.content }));
      const response = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          message: text,
          history,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => ({}))) as { message?: string; quota?: Quota };
        if (data.quota) setQuota(data.quota);
        throw new Error(data.message ?? "Assistant could not respond.");
      }

      await readAssistantStream(response.body);
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        clearStreamingText = false;
        setStreamingText((error as Error).message || "Assistant could not respond.");
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
      setOptimisticMessages([]);
      if (clearStreamingText) setStreamingText("");
      void refreshQuota();
    }
  }, [activeConversationId, createConversation, isStreaming, messages]);

  async function readAssistantStream(body: ReadableStream<Uint8Array>) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";

      for (const eventText of events) {
        const lines = eventText.split("\n");
        const event = lines.find((line) => line.startsWith("event: "))?.slice(7);
        const dataLine = lines.find((line) => line.startsWith("data: "))?.slice(6);
        if (!event || !dataLine) continue;

        const data = JSON.parse(dataLine) as { text?: string; message?: string } | Quota;
        if (event === "chunk" && "text" in data) {
          setStreamingText((current) => current + data.text);
        }
        if (event === "quota" && "remaining" in data) {
          setQuota(data);
        }
        if (event === "error" && "message" in data) {
          setStreamingText(data.message ?? "Assistant error.");
        }
      }
    }
  }

  async function refreshQuota() {
    const response = await fetch("/api/assistant/quota", { cache: "no-store" });
    if (response.ok) setQuota(await response.json());
  }

  async function startNewChat() {
    const id = await createConversation({ userId });
    setActiveConversationId(id);
    setOptimisticMessages([]);
    setStreamingText("");
    setMobileSidebarOpen(false);
  }

  function stopStreaming() {
    abortRef.current?.abort();
    setIsStreaming(false);
  }

  const currentConversation = conversations?.find((conversation) => conversation._id === activeConversationId);

  return (
    <main className="min-h-screen overflow-hidden bg-background text-foreground">
      <div className="flex h-screen">
        <aside className="hidden w-80 shrink-0 border-r border-border bg-card p-4 md:block">
          <AssistantSidebar
            conversations={conversations ?? []}
            activeConversationId={activeConversationId}
            onNewChat={startNewChat}
            onSelect={(id) => setActiveConversationId(id)}
            onDelete={async (id) => {
              await deleteConversation({ conversationId: id });
              if (activeConversationId === id) setActiveConversationId(null);
            }}
          />
        </aside>

        {mobileSidebarOpen ? (
          <div className="fixed inset-0 z-50 bg-black/70 md:hidden" onClick={() => setMobileSidebarOpen(false)}>
            <aside className="h-full w-80 max-w-[86vw] border-r border-border bg-card p-4" onClick={(event) => event.stopPropagation()}>
              <AssistantSidebar
                conversations={conversations ?? []}
                activeConversationId={activeConversationId}
                onNewChat={startNewChat}
                onSelect={(id) => {
                  setActiveConversationId(id);
                  setMobileSidebarOpen(false);
                }}
                onDelete={async (id) => {
                  await deleteConversation({ conversationId: id });
                  if (activeConversationId === id) setActiveConversationId(null);
                }}
              />
            </aside>
          </div>
        ) : null}

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-16 items-center justify-between border-b border-border px-4 md:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="flex h-11 w-11 items-center justify-center rounded-md border border-border md:hidden"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open conversations"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <p className="text-sm text-muted-foreground">Portfolio assistant</p>
                <h1 className="font-semibold text-white">{currentConversation?.title ?? "New chat"}</h1>
              </div>
            </div>
            <Link className="text-sm font-medium text-primary" href="/dashboard">
              Dashboard
            </Link>
          </header>

          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
            {messages.length === 0 && !streamingText ? (
              <WelcomeState onSubmit={submitMessage} />
            ) : (
              <div className="mx-auto flex max-w-3xl flex-col gap-4">
                {messages.map((message, index) => (
                  <MessageBubble key={message._id ?? `${message.role}-${index}-${message.createdAt}`} message={message} />
                ))}
                {streamingText ? (
                  <MessageBubble
                    message={{ role: "assistant", content: streamingText, createdAt: Date.now() }}
                    streaming={isStreaming}
                  />
                ) : null}
              </div>
            )}
          </div>

          <footer className="safe-bottom border-t border-border bg-background p-4">
            <div className="mx-auto max-w-3xl">
              <div className="flex gap-2 overflow-x-auto pb-3 md:hidden">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="shrink-0 rounded-full border border-border bg-card px-3 py-2 text-sm text-muted-foreground"
                    onClick={() => void submitMessage(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              <div className="rounded-lg border border-border bg-card p-2">
                <textarea
                  ref={textareaRef}
                  className="max-h-36 min-h-11 w-full resize-none bg-transparent px-3 py-2 text-white outline-none placeholder:text-muted-foreground"
                  rows={1}
                  placeholder="Ask about your holdings, risk, trades, or portfolio behavior..."
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                      event.preventDefault();
                      void submitMessage(draft);
                    }
                  }}
                />
                <div className="flex items-center justify-between gap-3 px-2 pb-1">
                  <p className="text-xs text-muted-foreground">
                    {quota.remaining} of {quota.limit} messages left today
                    {contextUsage > 0.5 ? ` - context ${Math.round(contextUsage * 100)}%` : ""}
                  </p>
                  {isStreaming ? (
                    <Button type="button" size="sm" variant="outline" onClick={stopStreaming}>
                      <Square className="h-4 w-4" />
                      Stop
                    </Button>
                  ) : (
                    <Button type="button" size="sm" disabled={!draft.trim() || quota.remaining <= 0} onClick={() => void submitMessage(draft)}>
                      <Send className="h-4 w-4" />
                      Send
                    </Button>
                  )}
                </div>
              </div>
              <p className="mt-2 text-center text-xs text-muted-foreground">
                AI assistant uses your portfolio data to answer questions. Not investment advice.
              </p>
            </div>
          </footer>
        </section>
      </div>
    </main>
  );
}

function AssistantSidebar({
  conversations,
  activeConversationId,
  onNewChat,
  onSelect,
  onDelete,
}: {
  conversations: Array<{ _id: Id<"assistantConversations">; title: string; updatedAt: number }>;
  activeConversationId: Id<"assistantConversations"> | null;
  onNewChat: () => void;
  onSelect: (id: Id<"assistantConversations">) => void;
  onDelete: (id: Id<"assistantConversations">) => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <Button type="button" className="w-full" onClick={onNewChat}>
        <Plus className="h-4 w-4" />
        New chat
      </Button>
      <div className="mt-4 flex-1 space-y-1 overflow-y-auto">
        {conversations.map((conversation) => (
          <div
            key={conversation._id}
            className={cn(
              "group flex min-h-11 w-full items-center justify-between gap-2 rounded-md text-left text-sm transition",
              activeConversationId === conversation._id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-background hover:text-white",
            )}
          >
            <button
              type="button"
              className="min-h-11 min-w-0 flex-1 truncate px-3 text-left"
              onClick={() => onSelect(conversation._id)}
            >
              {conversation.title}
            </button>
            <button
              type="button"
              className="hidden h-11 w-11 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-[#FF5000] group-hover:flex"
              onClick={(event) => {
                event.stopPropagation();
                onDelete(conversation._id);
              }}
              aria-label={`Delete ${conversation.title}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function WelcomeState({ onSubmit }: { onSubmit: (message: string) => void }) {
  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center py-10">
      <p className="text-sm font-medium uppercase tracking-[0.28em] text-muted-foreground">Claude portfolio coach</p>
      <h2 className="mt-3 text-3xl font-semibold text-white md:text-5xl">Ask about your actual account.</h2>
      <p className="mt-4 max-w-2xl text-muted-foreground">
        I&apos;ll ground answers in your positions, recent orders, portfolio history, and watchlists.
      </p>
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            className="min-h-16 rounded-lg border border-border bg-card p-4 text-left text-sm font-medium text-white transition hover:bg-white/[0.04] active:scale-[0.97]"
            onClick={() => onSubmit(suggestion)}
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}

function MessageBubble({ message, streaming = false }: { message: ChatMessage; streaming?: boolean }) {
  const user = message.role === "user";

  return (
    <div className={cn("flex", user ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-6 md:max-w-[78%]",
          user ? "bg-[#2563EB] text-white" : "bg-card text-foreground",
        )}
      >
        {user ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <div className="prose prose-invert max-w-none prose-p:my-2 prose-ul:my-2 prose-li:my-1">
            <ReactMarkdown>{message.content}</ReactMarkdown>
            {streaming ? <span className="ml-1 inline-block h-4 w-2 animate-pulse bg-primary align-middle" /> : null}
          </div>
        )}
      </div>
    </div>
  );
}
