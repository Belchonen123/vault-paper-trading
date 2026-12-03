"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { useMutation, useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import { cn } from "@/lib/utils";

const userId = "demo-user";

export function BriefingWidget() {
  const briefing = useQuery(api.briefings.getTodayBriefing, { userId });
  const markOpened = useMutation(api.briefings.markOpened);
  const [dismissed, setDismissed] = useState(false);
  const storageKey = briefing ? `vault-briefing-dismissed-${briefing.date}` : "";

  useEffect(() => {
    if (!storageKey) return;
    setDismissed(window.localStorage.getItem(storageKey) === "true");
  }, [storageKey]);

  const preview = useMemo(() => {
    if (!briefing?.content) return "";
    return briefing.content.replace(/[#*_>`-]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
  }, [briefing?.content]);

  if (!briefing || briefing.opened || dismissed) return null;
  const currentBriefing = briefing;

  function dismiss() {
    if (storageKey) window.localStorage.setItem(storageKey, "true");
    setDismissed(true);
    void markOpened({ id: currentBriefing._id });
  }

  return (
    <section className="rounded-lg border border-primary/30 bg-primary/10 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-primary">Today&apos;s briefing ready</p>
          <p className="mt-1 text-sm text-muted-foreground">{preview}...</p>
          <Link
            className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary transition hover:text-white active:scale-[0.97]"
            href="/dashboard/briefing"
          >
            Read more
          </Link>
        </div>
        <button
          className={cn("touch-hit rounded-full p-2 text-muted-foreground transition hover:text-white active:scale-[0.97]")}
          type="button"
          aria-label="Dismiss briefing"
          onClick={dismiss}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
