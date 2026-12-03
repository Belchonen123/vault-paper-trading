import type { Metadata } from "next";
import Link from "next/link";
import { Activity, BarChart3, Mail, ShieldAlert, Trophy } from "lucide-react";

import { BotLabClient } from "@/components/bots/bot-lab-client";
import { getBotLabData } from "@/lib/bots/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bot Lab | Vault",
  description: "Ten paper-trading bots compete in public with honest stats, equity curves, and significance labels.",
  openGraph: {
    title: "Bot Lab by Vault",
    description: "10 trading strategies competing in real time with paper money.",
    images: ["/lab/opengraph-image"],
  },
  twitter: { card: "summary_large_image", title: "Bot Lab by Vault" },
};

export default async function LabPage() {
  const data = await getBotLabData();
  const daysRunning = Math.max(1, Math.floor((Date.now() - data.startedAt) / 86_400_000));
  const totalTrades = data.rows.reduce((sum, row) => sum + (row.stats?.totalTrades ?? 0), 0);
  const best = data.rows[0];
  const notional = data.rows.reduce((sum, row) => sum + (row.stats?.totalTrades ?? 0) * 850, 0);

  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <section className="relative overflow-hidden rounded-lg border border-border bg-card p-6 sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(0,200,5,0.16),transparent_34%)]" />
          <div className="relative grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <div className="inline-flex min-h-11 items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 text-sm font-medium text-primary">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-primary" />
                Live updating daily
              </div>
              <h1 className="mt-6 text-4xl font-semibold tracking-normal text-white sm:text-6xl">Bot Lab</h1>
              <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
                10 trading strategies competing in real time. Updated daily. Started {new Date(data.startedAt).toLocaleDateString()}.
              </p>
              <p className="mt-4 max-w-2xl text-sm text-muted-foreground">
                These bots use Alpaca paper trading. Past performance does not predict future results. Educational research only.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-[0.97]" href="/lab/compare">
                  Compare bots
                </Link>
                <Link className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold text-white transition hover:bg-white/5 active:scale-[0.97]" href="/lab/learnings">
                  What we learned
                </Link>
              </div>
            </div>
            <div className="h-56 overflow-hidden rounded-lg border border-border bg-background p-4">
              <RacingLines rows={data.rows.slice(0, 10)} />
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-4">
          <Stat icon={<Activity className="h-4 w-4" />} label="Total trades" value={totalTrades.toLocaleString()} />
          <Stat icon={<BarChart3 className="h-4 w-4" />} label="Notional traded" value={currency(notional)} />
          <Stat icon={<ShieldAlert className="h-4 w-4" />} label="Days running" value={String(daysRunning)} />
          <Stat icon={<Trophy className="h-4 w-4" />} label="Best performer" value={best?.bot.name ?? "Pending"} />
        </section>

        <section className="mt-6">
          <BotLabClient rows={data.rows} />
        </section>

        <section className="mt-6 grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="text-xl font-semibold text-white">Latest daily journal</h2>
            <div className="prose prose-invert mt-4 max-w-none text-sm">
              <pre className="whitespace-pre-wrap font-sans text-muted-foreground">{data.posts[0]?.content}</pre>
            </div>
            <Link className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-primary" href="/lab/daily">
              Read all daily notes
            </Link>
          </div>
          <form action="/api/lab/subscribe" method="post" className="rounded-lg border border-border bg-card p-5">
            <Mail className="h-5 w-5 text-primary" />
            <h2 className="mt-4 text-xl font-semibold text-white">Get daily updates</h2>
            <p className="mt-2 text-sm text-muted-foreground">A 5 PM ET digest with the day&apos;s winner, loser, notable trades, and statistical context.</p>
            <input name="email" type="email" required placeholder="you@example.com" className="mt-4 h-12 w-full rounded-md border border-border bg-background px-3 text-white outline-none ring-ring transition placeholder:text-muted-foreground focus:ring-2" />
            <button className="mt-3 min-h-11 w-full rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-[0.97]" type="submit">
              Subscribe
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">{icon}</div>
      <p className="mt-4 text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
    </div>
  );
}

function RacingLines({ rows }: { rows: Array<{ bot: { slug: string; name: string }; snapshots: Array<{ equity: number }> }> }) {
  return (
    <div className="relative h-full">
      {rows.map((row, index) => {
        const values = row.snapshots.slice(-36).map((point) => point.equity);
        const min = Math.min(...values);
        const max = Math.max(...values);
        const path = values.map((value, pointIndex) => {
          const x = (pointIndex / Math.max(1, values.length - 1)) * 100;
          const y = 90 - ((value - min) / Math.max(1, max - min)) * 70 + index * 0.8;
          return `${pointIndex === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
        }).join(" ");
        return (
          <svg key={row.bot.slug} className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d={path} fill="none" stroke={index === 0 ? "#00C805" : "rgba(255,255,255,0.25)"} strokeWidth={index === 0 ? 1.8 : 1} />
          </svg>
        );
      })}
    </div>
  );
}

function currency(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}
