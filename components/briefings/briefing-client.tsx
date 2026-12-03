"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import { ArrowLeft, Pause, Play, RefreshCw, Volume2 } from "lucide-react";
import { useAction, useMutation, useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast-provider";
import { cn } from "@/lib/utils";

const userId = "demo-user";

export function BriefingClient() {
  const today = useQuery(api.briefings.getTodayBriefing, { userId });
  const archive = useQuery(api.briefings.listBriefings, { userId, limit: 30 });
  const generate = useAction(api.briefings.generateBriefingNow);
  const markOpened = useMutation(api.briefings.markOpened);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentWord, setCurrentWord] = useState(-1);
  const [openArchiveId, setOpenArchiveId] = useState<string | null>(null);

  useEffect(() => {
    if (today && !today.opened) void markOpened({ id: today._id });
  }, [markOpened, today]);

  const transcriptWords = useMemo(() => (today?.content ?? "").replace(/[#*_>`-]/g, "").split(/\s+/).filter(Boolean), [today?.content]);

  function stopSpeech() {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setCurrentWord(-1);
  }

  function speak() {
    if (!today?.content) return;
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(transcriptWords.join(" "));
    utterance.rate = 0.96;
    utterance.pitch = 1;
    utterance.onboundary = (event) => {
      if (event.name !== "word") return;
      const before = utterance.text.slice(0, event.charIndex).trim();
      setCurrentWord(before ? before.split(/\s+/).length : 0);
    };
    utterance.onend = stopSpeech;
    utterance.onerror = stopSpeech;
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  async function generateNow() {
    setIsGenerating(true);
    try {
      await generate({});
      showToast("Briefing generated", "Fresh market context is ready.");
    } catch {
      showToast("Briefing unavailable", "Vault could not generate a briefing right now.");
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-white" href="/dashboard">
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>

        <section className="mt-6 rounded-lg border border-border bg-card">
          <header className="flex flex-col gap-4 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.22em] text-primary">Daily AI briefing</p>
              <h1 className="mt-2 text-2xl font-semibold text-white">
                {today ? new Date(`${today.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : "Today"}
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={speak} disabled={!today?.content}>
                {isSpeaking ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {isSpeaking ? "Pause" : "Listen instead"}
              </Button>
              <Button type="button" onClick={() => void generateNow()} disabled={isGenerating}>
                <RefreshCw className={cn("h-4 w-4", isGenerating ? "animate-spin" : "")} />
                {isGenerating ? "Generating..." : "Generate now"}
              </Button>
            </div>
          </header>

          <div className="p-5">
            {!today ? (
              <div className="rounded-lg border border-dashed border-border bg-background p-8 text-center">
                <Play className="mx-auto h-8 w-8 text-primary" />
                <h2 className="mt-4 text-xl font-semibold text-white">No briefing yet today</h2>
                <p className="mt-2 text-sm text-muted-foreground">Daily briefings run before market open. You can generate one manually for testing.</p>
              </div>
            ) : (
              <article className="prose prose-invert max-w-none prose-headings:text-white prose-a:text-primary prose-strong:text-white">
                <ReactMarkdown>{today.content}</ReactMarkdown>
              </article>
            )}

            {isSpeaking && transcriptWords.length ? (
              <div className="mt-6 max-h-48 overflow-y-auto rounded-lg border border-border bg-background p-4 text-sm leading-7 text-muted-foreground">
                {transcriptWords.map((word, index) => (
                  <span key={`${word}-${index}`} className={cn(index === currentWord ? "rounded bg-primary/20 text-primary" : "")}>
                    {word}{" "}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-card">
          <header className="border-b border-border p-5">
            <h2 className="text-xl font-semibold text-white">Archive</h2>
            <p className="mt-1 text-sm text-muted-foreground">The last 30 briefings, newest first.</p>
          </header>
          <div className="divide-y divide-border">
            {(archive ?? []).map((item) => (
              <div key={item._id} className="p-5">
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-between gap-4 text-left"
                  onClick={() => setOpenArchiveId(openArchiveId === item._id ? null : item._id)}
                >
                  <span className="font-medium text-white">{new Date(`${item.date}T12:00:00`).toLocaleDateString()}</span>
                  <span className="text-sm text-muted-foreground">{openArchiveId === item._id ? "Collapse" : "Open"}</span>
                </button>
                {openArchiveId === item._id ? (
                  <div className="prose prose-invert mt-4 max-w-none prose-headings:text-white prose-strong:text-white">
                    <ReactMarkdown>{item.content}</ReactMarkdown>
                  </div>
                ) : null}
              </div>
            ))}
            {archive && archive.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Past briefings will appear here once generated.</p> : null}
          </div>
        </section>
      </div>
    </main>
  );
}
