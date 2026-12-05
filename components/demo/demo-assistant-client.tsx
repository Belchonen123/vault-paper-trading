"use client";

import { useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { track } from "@/lib/observability/track";

import { Button } from "@/components/ui/button";

type Message = { role: "user" | "assistant"; content: string };
const suggestions = ["What's my biggest position?", "Am I too concentrated?", "What were my best and worst trades?", "Should I buy AAPL?"];

export function DemoAssistantClient() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [remaining, setRemaining] = useState(5);

  async function submit(text: string) {
    const message = text.trim();
    if (!message || remaining <= 0) return;
    setDraft("");
    setRemaining((value) => value - 1);
    setMessages((current) => [...current, { role: "user", content: message }]);
    track("demo_chat_message");
    const response = await fetch("/api/demo/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
    const data = (await response.json()) as { answer: string };
    setMessages((current) => [...current, { role: "assistant", content: data.answer }]);
  }

  return (
    <main className="min-h-screen bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <header className="flex items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">Demo</p>
            <h1 className="mt-1 text-3xl font-semibold text-white">AI portfolio assistant</h1>
          </div>
          <Link className="text-sm font-medium text-primary" href="/demo">Back to demo</Link>
        </header>
        <section className="min-h-[520px] rounded-lg border border-border bg-card p-4">
          {messages.length === 0 ? (
            <div className="flex min-h-[420px] flex-col justify-center">
              <h2 className="text-3xl font-semibold text-white">Ask about the demo portfolio.</h2>
              <p className="mt-3 text-muted-foreground">Limited to 5 messages per session. Grounded in simulated positions, orders, and analytics.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {suggestions.map((item) => <button key={item} className="rounded-lg border border-border bg-background p-4 text-left text-sm font-medium text-white" onClick={() => void submit(item)}>{item}</button>)}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((message, index) => (
                <div key={index} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
                  <div className={message.role === "user" ? "max-w-[82%] rounded-2xl bg-[#2563EB] px-4 py-3 text-sm text-white" : "max-w-[82%] rounded-2xl bg-background px-4 py-3 text-sm leading-6 text-foreground"}>
                    {message.content}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        <div className="rounded-lg border border-border bg-card p-2">
          <textarea className="min-h-11 w-full resize-none bg-transparent px-3 py-2 text-white outline-none" placeholder="Ask a demo portfolio question..." value={draft} onChange={(event) => setDraft(event.target.value)} />
          <div className="flex items-center justify-between px-2 pb-1">
            <p className="text-xs text-muted-foreground">{remaining} demo messages left</p>
            <Button disabled={!draft.trim() || remaining <= 0} onClick={() => void submit(draft)}><Send className="h-4 w-4" /> Send</Button>
          </div>
        </div>
      </div>
    </main>
  );
}
