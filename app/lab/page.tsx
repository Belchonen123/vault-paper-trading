import type { Metadata } from "next";
import Link from "next/link";
import { Activity, BarChart3, ShieldAlert, Trophy } from "lucide-react";

import { SimulationNotice } from "@/components/bots/simulation-notice";
import { BotLabClient } from "@/components/bots/bot-lab-client";
import { getBotLabData } from "@/lib/bots/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bot Lab",
  description: "A simulated leaderboard of ten trading strategies: equity curves, risk statistics and a daily journal, built on generated data.",
  openGraph: {
    title: "Bot Lab by Vault",
    description: "A simulated leaderboard of 10 trading strategies. Generated data, not market results.",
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
        <SimulationNotice className="mb-6" />
        <section className="relative overflow-hidden rounded-lg border border-border bg-card p-6 sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(0,200,5,0.16),transparent_34%)]" />
          <div className="relative grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <div className="inline-flex min-h-11 items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 text-sm font-medium text-primary">
                <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                Simulated demo
              </div>
              <h1 className="mt-6 text-4xl font-semibold tracking-normal text-white sm:text-6xl">Bot Lab</h1>
              <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
                Ten trading strategies on one leaderboard, with equity curves, risk statistics and a daily journal. The run is simulated and began {new Date(data.startedAt).toLocaleDateString()}.
              </p>
              <p className="mt-4 max-w-2xl text-sm text-muted-foreground">
                No orders are sent to a broker. The figures are generated, so they say nothing about how these strategies perform in a real market. Educational only.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-[0.97]" href="/lab/compare">
                  Compare bots
                </Link>
                <Link className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold text-white transition hover:bg-white/5 active:scale-[0.97]" href="/lab/learnings">
                  How to read the lab
                </Link>
              </div>
            </div>
            <div className="h-56 overflow-hidden rounded-lg border border-border bg-background p-4">
              <RacingLines rows={data.rows.slice(0, 10)} />
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-4">
          <Stat icon={<Activity className="h-4 w-4" />} label="Simulated trades" value={totalTrades.toLocaleString()} />
          <Stat icon={<BarChart3 className="h-4 w-4" />} label="Simulated notional" value={currency(notional)} />
          <Stat icon={<ShieldAlert className="h-4 w-4" />} label="Days running" value={String(daysRunning)} />
          <Stat icon={<Trophy className="h-4 w-4" />} label="Top of the board" value={best?.bot.name ?? "Pending"} />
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
          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="text-xl font-semibold text-white">Want real numbers?</h2>
            <p className="mt-2 text-sm text-muted-foreground">Autopilot runs eight methods side by side on real SPY prices with $1,000 of paper money each, and compares every one against simply holding SPY.</p>
            <Link className="mt-4 inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-[0.97]" href="/dashboard/autopilot">
              Open Autopilot
            </Link>
          </div>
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
