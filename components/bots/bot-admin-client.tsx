"use client";

import { useState } from "react";
import { useMutation } from "convex/react";

import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast-provider";

type Row = { bot: { _id?: string; slug: string; name: string; status: "running" | "paused" | "stopped" }; stats: { totalReturn: number; totalTrades: number } | null };

export function BotAdminClient({ rows }: { rows: Row[] }) {
  const setStatus = useMutation(api.bots.setBotStatus);
  const resetBot = useMutation(api.bots.resetBot);
  const [busy, setBusy] = useState<string | null>(null);

  async function update(id: string | undefined, status: "running" | "paused" | "stopped") {
    if (!id) return;
    setBusy(id);
    try {
      await setStatus({ id: id as never, status });
      showToast("Bot updated", `Status changed to ${status}.`);
    } finally {
      setBusy(null);
    }
  }

  async function reset(id: string | undefined) {
    if (!id) return;
    setBusy(id);
    try {
      await resetBot({ id: id as never });
      showToast("Bot reset", "Virtual account returned to starting capital.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      {rows.map((row) => (
        <div key={row.bot.slug} className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-white">{row.bot.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{row.bot.status} · {((row.stats?.totalReturn ?? 0) * 100).toFixed(2)}% · {row.stats?.totalTrades ?? 0} trades</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy === row.bot._id} onClick={() => void update(row.bot._id, "running")}>Resume</Button>
            <Button size="sm" variant="outline" disabled={busy === row.bot._id} onClick={() => void update(row.bot._id, "paused")}>Pause</Button>
            <Button size="sm" variant="outline" disabled={busy === row.bot._id} onClick={() => void reset(row.bot._id)}>Reset</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
