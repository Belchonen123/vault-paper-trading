"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, CheckCircle2, Newspaper, Star } from "lucide-react";

import { StockPriceChart } from "@/components/stocks/stock-price-chart";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast-provider";
import { formatAssetPrice } from "@/lib/assets";
import type { getDemoStock } from "@/lib/demo/generator";
import type { StockTimeframe } from "@/lib/stock-data";

const ranges: StockTimeframe[] = ["1D", "1W", "1M", "3M", "1Y", "5Y"];

export function DemoStockClient({ stock }: { stock: ReturnType<typeof getDemoStock> }) {
  const [range, setRange] = useState<StockTimeframe>("1D");
  const [orderPulse, setOrderPulse] = useState(false);

  function simulate(side: "buy" | "sell") {
    const existing = JSON.parse(sessionStorage.getItem("vault-demo-orders") ?? "[]") as unknown[];
    sessionStorage.setItem("vault-demo-orders", JSON.stringify([{ symbol: stock.symbol, side, at: Date.now() }, ...existing]));
    setOrderPulse(true);
    showToast("Demo order filled", `${side === "buy" ? "Bought" : "Sold"} ${stock.symbol} with simulated paper money.`);
    window.setTimeout(() => setOrderPulse(false), 900);
  }

  return (
    <section className="space-y-5">
      <section className="rounded-lg border border-border bg-card p-5 md:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.28em] text-muted-foreground">Demo stock detail</p>
            <h1 className="mt-3 text-5xl font-semibold text-white">{stock.symbol}</h1>
            <p className="mt-2 text-lg text-muted-foreground">{stock.name} - {stock.sector}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="bg-background"><Bell className="h-4 w-4" /> Alert</Button>
            <Button variant="outline" className="bg-background"><Star className="h-4 w-4" /> Watchlist</Button>
          </div>
        </div>
        <div className="mt-8">
          <p className="text-sm text-muted-foreground">Demo live estimate</p>
          <p className="mt-2 text-4xl font-semibold text-white">{formatAssetPrice(stock.price, stock.symbol.includes("/") ? "crypto" : "stocks")}</p>
          <p className={stock.dayChange >= 0 ? "mt-1 text-primary" : "mt-1 text-[#FF5000]"}>{(stock.dayChange * 100).toFixed(2)}% today</p>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {ranges.map((item) => <Button key={item} size="sm" variant={range === item ? "default" : "outline"} onClick={() => setRange(item)}>{item}</Button>)}
        </div>
        <div className="mt-4 rounded-lg border border-border bg-background p-2">
          <StockPriceChart bars={stock.charts[range]} timeframe={range} assetClass={stock.symbol.includes("/") ? "crypto" : "stocks"} />
        </div>
      </section>
      <section className="grid gap-3 sm:grid-cols-2">
        <Button className="h-12" onClick={() => simulate("buy")}>{orderPulse ? <CheckCircle2 className="h-4 w-4" /> : null} Buy {stock.symbol}</Button>
        <Button className="h-12" variant="outline" onClick={() => simulate("sell")}>Sell {stock.symbol}</Button>
      </section>
      <section className="rounded-lg border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Newspaper className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-semibold text-white">Demo news</h2>
        </div>
        <div className="mt-4 space-y-3">
          {["Analysts watch earnings quality as AI spending rises", "Market breadth improves while megacap tech leads", "Paper trading helps new investors practice risk controls"].map((headline) => (
            <div key={headline} className="rounded-lg border border-border bg-background p-4">
              <p className="font-medium text-white">{headline}</p>
              <p className="mt-1 text-sm text-muted-foreground">Demo Wire - 2h ago</p>
            </div>
          ))}
        </div>
      </section>
      <Link className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground" href="/sign-up">
        Sign up to trade your own paper account
      </Link>
    </section>
  );
}
