"use client";

import { useMemo, useState } from "react";

import { BotEquityChart } from "@/components/bots/bot-equity-chart";
import { cn } from "@/lib/utils";

type Row = {
  bot: { slug: string; name: string };
  stats: { totalReturn: number; sharpeRatio: number; maxDrawdown: number; winRate: number } | null;
  snapshots: Array<{ date: string; equity: number }>;
};

export function BotCompareClient({ rows }: { rows: Row[] }) {
  const [selected, setSelected] = useState(rows.slice(0, 3).map((row) => row.bot.slug));
  const primary = useMemo(() => rows.find((row) => row.bot.slug === selected[0]) ?? rows[0], [rows, selected]);
  const benchmark = useMemo(() => {
    const peers = rows.filter((row) => selected.includes(row.bot.slug)).slice(1, 5);
    if (!peers.length) return rows.find((row) => row.bot.slug === "buy-and-hold")?.snapshots ?? [];
    return peers[0]?.snapshots ?? [];
  }, [rows, selected]);

  function toggle(slug: string) {
    setSelected((current) => current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug].slice(0, 5));
  }

  return (
    <div className="grid gap-6">
      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-white">Select up to 5 bots</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {rows.map((row) => (
            <button
              key={row.bot.slug}
              type="button"
              className={cn("min-h-11 rounded-md border px-3 text-sm transition active:scale-[0.97]", selected.includes(row.bot.slug) ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground")}
              onClick={() => toggle(row.bot.slug)}
            >
              {row.bot.name}
            </button>
          ))}
        </div>
      </section>
      {primary ? (
        <section className="rounded-lg border border-border bg-card p-5">
          <BotEquityChart snapshots={primary.snapshots} benchmark={benchmark} />
          <p className="mt-3 text-sm text-muted-foreground">Chart shows the first selected bot against the next selected bot or SPY benchmark.</p>
        </section>
      ) : null}
      <section className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="grid grid-cols-5 gap-3 border-b border-border px-4 py-3 text-xs uppercase tracking-wide text-muted-foreground">
          <span>Bot</span><span>Return</span><span>Sharpe</span><span>Max DD</span><span>Win</span>
        </div>
        {rows.filter((row) => selected.includes(row.bot.slug)).map((row) => (
          <div key={row.bot.slug} className="grid grid-cols-5 gap-3 border-b border-border px-4 py-3 text-sm">
            <span className="font-medium text-white">{row.bot.name}</span>
            <span className="text-primary">{percent(row.stats?.totalReturn ?? 0)}</span>
            <span>{(row.stats?.sharpeRatio ?? 0).toFixed(2)}</span>
            <span className="text-[#FF5000]">{percent(row.stats?.maxDrawdown ?? 0)}</span>
            <span>{percent(row.stats?.winRate ?? 0)}</span>
          </div>
        ))}
      </section>
    </div>
  );
}

function percent(value: number) {
  return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)}%`;
}
