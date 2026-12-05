import type { Metadata } from "next";
import Link from "next/link";
import {
  BarChart3,
  Clock3,
  Layers3,
  LineChart,
  ListChecks,
  Mail,
  Smartphone,
  WalletCards,
} from "lucide-react";

import { LandingCta } from "@/components/landing/landing-cta";
import { PortfolioDemo } from "@/components/landing/portfolio-demo";
import { CONTACT_EMAIL, GITHUB_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "Vault | Paper Trading With Live Market Data" },
  description:
    "Practice stock trading with live market data, Convex-backed watchlists, Alpaca paper trading, and zero financial risk.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Vault",
    description: "Trade with conviction. Risk nothing.",
    url: "/",
    siteName: "Vault",
    images: [{ url: "/opengraph-image", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vault",
    description: "Trade with conviction. Risk nothing.",
    images: ["/opengraph-image"],
  },
};

const features = [
  {
    title: "Real-Time Market Data",
    body: "Alpaca market data refreshed every few seconds, with clear fallback states.",
    icon: LineChart,
  },
  {
    title: "Paper Trading",
    body: "Practice with $100,000 virtual cash before risking real capital.",
    icon: WalletCards,
  },
  {
    title: "Full Order Types",
    body: "Market and limit order flows with GTC-ready guardrails.",
    icon: ListChecks,
  },
  {
    title: "Multiple Watchlists",
    body: "Track every symbol, sector, and idea you care about.",
    icon: Layers3,
  },
  {
    title: "Portfolio Analytics",
    body: "P&L, buying power, cash, positions, and performance over time.",
    icon: BarChart3,
  },
  {
    title: "Mobile-First Design",
    body: "Built to feel fast and native on every device.",
    icon: Smartphone,
  },
];

const steps = [
  "Open the demo, no account needed",
  "Place paper orders against real market prices",
  "Review your analytics or ask the assistant",
];

const showcases = [
  { title: "Dashboard", body: "Positions, portfolio chart, watchlists, alerts, and recent activity.", href: "/demo" },
  { title: "Stock detail", body: "Candles, demo order flow, news-style context, alerts, and watchlists.", href: "/demo/stocks/AAPL" },
  { title: "AI assistant", body: "Ask natural-language questions grounded in the demo portfolio.", href: "/demo/assistant" },
];

const principles = [
  "Real-time prices, paper money, zero risk.",
  "Practice trading like the pros, with the same APIs they use.",
  "Your portfolio, plus an AI that actually understands it.",
];

export default function Home() {
  return (
    <main className="overflow-x-hidden bg-background text-foreground">
      <section className="relative min-h-screen px-6 pb-16 pt-20 sm:px-8 lg:px-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_14%,rgba(0,200,5,0.16),transparent_32%),linear-gradient(135deg,rgba(255,80,0,0.08),transparent_35%),linear-gradient(180deg,#0A0A0A_0%,#050505_100%)]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 lg:grid-cols-[1fr_480px] lg:items-center">
          <div className="max-w-3xl">
            <p className="text-sm font-medium uppercase tracking-[0.32em] text-muted-foreground">
              Paper trading platform
            </p>
            <h1 className="mt-6 text-6xl font-semibold tracking-normal text-white sm:text-8xl">
              Vault
            </h1>
            <p className="mt-6 text-balance text-2xl leading-9 text-white sm:text-3xl">
              Trade with conviction. Risk nothing.
            </p>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-muted-foreground">
              A stock and crypto trading experience on Alpaca&apos;s paper trading API.
              Practice with market prices that refresh every few seconds, and zero risk.
            </p>
            <div className="mt-9">
              <LandingCta />
            </div>
          </div>
          <PortfolioDemo />
        </div>
      </section>

      <section className="border-t border-border px-6 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold text-white sm:text-4xl">Everything a serious paper trader needs</h2>
            <p className="mt-4 text-muted-foreground">
              The core trading loop is fast, focused, and ready for real data without real-money exposure.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {features.map((feature) => {
              const Icon = feature.icon;

              return (
                <article key={feature.title} className="rounded-lg border border-border bg-card p-5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 text-lg font-semibold text-white">{feature.title}</h3>
                  <p className="mt-2 leading-7 text-muted-foreground">{feature.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-t border-border px-6 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="text-3xl font-semibold text-white sm:text-4xl">See it in action</h2>
              <p className="mt-4 max-w-2xl text-muted-foreground">
                Open a fully populated demo workspace with realistic fake positions, orders, analytics, and an AI assistant.
              </p>
            </div>
            <Link className="text-sm font-semibold text-primary" href="/demo">Launch demo -&gt;</Link>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {showcases.map((item, index) => (
              <Link key={item.title} href={item.href} className="group overflow-hidden rounded-lg border border-border bg-card transition hover:border-primary/40">
                <div className="aspect-[16/10] bg-[radial-gradient(circle_at_30%_20%,rgba(0,200,5,0.22),transparent_34%),linear-gradient(135deg,#1A1A1A,#0A0A0A)] p-4">
                  <div className="h-full rounded-md border border-white/10 bg-background/80 p-3">
                    <div className="h-3 w-24 rounded bg-primary/60" />
                    <div className="mt-5 h-20 rounded bg-white/10" />
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div className="h-10 rounded bg-white/10" />
                      <div className="h-10 rounded bg-white/10" />
                      <div className="h-10 rounded bg-white/10" />
                    </div>
                    {index === 2 ? <div className="mt-3 h-12 rounded bg-[#2563EB]/40" /> : null}
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="font-semibold text-white group-hover:text-primary">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.body}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border px-6 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-3">
          {principles.map((quote) => (
            <blockquote key={quote} className="rounded-lg border border-border bg-card p-6 text-xl font-semibold leading-8 text-white">
              &quot;{quote}&quot;
            </blockquote>
          ))}
        </div>
      </section>

      <section className="border-t border-border px-6 py-14 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm font-medium uppercase tracking-[0.28em] text-muted-foreground">Built with</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {["Next.js", "Convex", "Alpaca", "Clerk", "Anthropic"].map((item) => (
              <span key={item} className="rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-white">{item}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border px-6 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-3xl font-semibold text-white sm:text-4xl">How it works</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <article key={step} className="rounded-lg border border-border bg-card p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                  {index + 1}
                </div>
                <h3 className="mt-5 text-xl font-semibold text-white">{step}</h3>
              </article>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border px-6 py-10 sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="font-semibold text-white">Vault</p>
            <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
              <Clock3 className="h-4 w-4" />
              Built with Next.js, Convex, Alpaca
            </p>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">
              Paper trading only. Not affiliated with Alpaca, Robinhood, or any broker. Educational use.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:gap-5">
            <Link className="touch-hit flex items-center gap-2 text-sm text-muted-foreground hover:text-white" href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
              GitHub
            </Link>
            <Link className="touch-hit flex items-center gap-2 text-sm text-muted-foreground hover:text-white" href={`mailto:${CONTACT_EMAIL}`}>
              <Mail className="h-4 w-4" aria-hidden="true" />
              {CONTACT_EMAIL}
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
