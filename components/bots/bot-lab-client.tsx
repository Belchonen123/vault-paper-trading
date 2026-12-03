"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpDown, Trophy } from "lucide-react";

import { BotSparkline } from "@/components/bots/bot-sparkline";
import { cn } from "@/lib/utils";

type Row = {
  bot: { slug: string; name: string; description: string; startedAt: number; status: string };
  stats: { totalReturn: number; weekReturn: number; monthReturn: number; ytdReturn: number; sharpeRatio: number; maxDrawdown: number; winRate: number; totalTrades: number; significanceLabel: string } | null;
  snapshots: Array<{ equity: number; dailyReturn: number }>;
};

type SortKey = "daily" | "weekReturn" | "monthReturn" | "ytdReturn" | "totalReturn" | "sharpeRatio" | "winRate" | "maxDrawdown";

export function BotLabClient({ rows }: { rows: Row[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("totalReturn");
  const sorted = useMemo(() => {
    return [...rows].sort((left, right) => valueFor(right, sortKey) - valueFor(left, sortKey));
  }, [rows, sortKey]);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="hidden min-w-[980px] grid-cols-[70px_1.2fr_1.5fr_repeat(7,minmax(90px,1fr))_140px] items-center gap-3 border-b border-border px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground lg:grid">
        <span>Rank</span>
        <span>Bot</span>
        <span>Strategy</span>
        <SortButton label="Today" active={sortKey === "daily"} onClick={() => setSortKey("daily")} />
        <SortButton label="Week" active={sortKey === "weekReturn"} onClick={() => setSortKey("weekReturn")} />
        <SortButton label="Month" active={sortKey === "monthReturn"} onClick={() => setSortKey("monthReturn")} />
        <SortButton label="All-time" active={sortKey === "totalReturn"} onClick={() => setSortKey("totalReturn")} />
        <SortButton label="Sharpe" active={sortKey === "sharpeRatio"} onClick={() => setSortKey("sharpeRatio")} />
        <SortButton label="Win" active={sortKey === "winRate"} onClick={() => setSortKey("winRate")} />
        <SortButton label="DD" active={sortKey === "maxDrawdown"} onClick={() => setSortKey("maxDrawdown")} />
        <span>Spark</span>
      </div>
      <div className="divide-y divide-border">
        {sorted.map((row, index) => (
          <Link
            key={row.bot.slug}
            className={cn(
              "block transition hover:bg-white/[0.04] active:scale-[0.997] lg:grid lg:min-w-[980px] lg:grid-cols-[70px_1.2fr_1.5fr_repeat(7,minmax(90px,1fr))_140px] lg:items-center lg:gap-3 lg:px-4 lg:py-4",
              index === 0 ? "bg-[#D6A73A]/10" : "",
              index === 1 ? "bg-white/[0.045]" : "",
              index === 2 ? "bg-[#CD7F32]/10" : "",
            )}
            href={`/lab/${row.bot.slug}`}
          >
            <div className="flex items-start justify-between gap-4 p-4 lg:contents lg:p-0">
              <div className="flex min-w-0 items-start gap-3 lg:contents">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background text-sm font-semibold text-white lg:h-auto lg:w-auto lg:justify-start lg:border-0 lg:bg-transparent">
                  {index === 0 ? <Trophy className="h-4 w-4 text-[#D6A73A]" /> : `#${index + 1}`}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-white">{row.bot.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground lg:hidden">{row.bot.description}</p>
                  <p className="mt-2 text-xs text-primary lg:hidden">{row.stats?.significanceLabel}</p>
                </div>
              </div>
              <div className="text-right lg:hidden">
                <p className={cn("font-semibold", tone(row.stats?.totalReturn ?? 0))}>{formatPercent(row.stats?.totalReturn ?? 0)}</p>
                <BotSparkline points={row.snapshots} positive={(row.stats?.totalReturn ?? 0) >= 0} />
              </div>
            </div>
            <p className="hidden text-sm text-muted-foreground lg:block">{row.bot.description}</p>
            <Metric value={latestDaily(row)} percent />
            <Metric value={row.stats?.weekReturn ?? 0} percent />
            <Metric value={row.stats?.monthReturn ?? 0} percent />
            <Metric value={row.stats?.totalReturn ?? 0} percent />
            <Metric value={row.stats?.sharpeRatio ?? 0} />
            <Metric value={row.stats?.winRate ?? 0} percent />
            <Metric value={row.stats?.maxDrawdown ?? 0} percent />
            <div className="hidden lg:block">
              <BotSparkline points={row.snapshots} positive={(row.stats?.totalReturn ?? 0) >= 0} />
              <p className="mt-1 text-xs text-muted-foreground">{row.stats?.totalTrades ?? 0} trades · {row.stats?.significanceLabel}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function SortButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={cn("inline-flex items-center gap-1 text-left transition hover:text-white", active ? "text-white" : "")} onClick={onClick}>
      {label}
      <ArrowUpDown className="h-3 w-3" />
    </button>
  );
}

function Metric({ value, percent = false }: { value: number; percent?: boolean }) {
  return <span className={cn("hidden tabular-nums lg:block", tone(value))}>{percent ? formatPercent(value) : value.toFixed(2)}</span>;
}

function valueFor(row: Row, key: SortKey) {
  if (key === "daily") return latestDaily(row);
  return Number(row.stats?.[key] ?? 0);
}

function latestDaily(row: Row) {
  return row.snapshots[row.snapshots.length - 1]?.dailyReturn ?? 0;
}

function formatPercent(value: number) {
  return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)}%`;
}

function tone(value: number) {
  return value >= 0 ? "text-primary" : "text-[#FF5000]";
}
