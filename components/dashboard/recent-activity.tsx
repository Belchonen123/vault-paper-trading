"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Search } from "lucide-react";

import { formatAssetPrice, isCryptoSymbol } from "@/lib/assets";

type ActivityEvent = {
  id: string;
  kind: "order" | "dividend";
  symbol: string;
  side?: "buy" | "sell";
  qty?: number;
  price?: number;
  status?: string;
  timestamp: string;
  amount?: number;
};

export function RecentActivity() {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  async function loadActivity() {
    const response = await fetch("/api/activity/recent", { cache: "no-store" });
    if (!response.ok) {
      setEvents([]);
      return;
    }

    const data = (await response.json()) as { events: ActivityEvent[] };
    setEvents(data.events);
  }

  useEffect(() => {
    let mounted = true;

    async function run() {
      setIsLoading(true);
      await loadActivity();
      if (mounted) {
        setIsLoading(false);
      }
    }

    void run();

    const stream = new EventSource("/api/orders/stream");
    stream.addEventListener("trade_update", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        data?: {
          event?: string;
          order?: {
            id: string;
            symbol: string;
            side: "buy" | "sell";
            filled_qty: string;
            qty: string | null;
            filled_avg_price: string | null;
            limit_price: string | null;
            status: string;
            filled_at: string | null;
            submitted_at: string | null;
            created_at: string;
          };
          price?: string;
        };
      };
      const order = payload.data?.order;

      if (!order) {
        return;
      }

      const nextEvent: ActivityEvent = {
        id: order.id,
        kind: "order",
        symbol: order.symbol,
        side: order.side,
        qty: Number(order.filled_qty || order.qty || 0),
        price: Number(payload.data?.price ?? order.filled_avg_price ?? order.limit_price ?? 0),
        status: order.status,
        timestamp: order.filled_at ?? order.submitted_at ?? order.created_at,
      };

      setEvents((current) => [nextEvent, ...current.filter((item) => item.id !== nextEvent.id)].slice(0, 5));
    });

    return () => {
      mounted = false;
      stream.close();
    };
  }, []);

  return (
    <section className="rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <div>
          <h2 className="text-xl font-semibold text-white">Recent activity</h2>
          <p className="mt-1 text-sm text-muted-foreground">Orders and account events.</p>
        </div>
        <Link className="text-sm font-medium text-primary" href="/dashboard/orders">
          View all activity
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-3 p-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="h-12 animate-pulse rounded-md bg-white/10" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="flex min-h-44 flex-col items-center justify-center px-6 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Search className="h-5 w-5" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-white">No activity yet</h3>
          <p className="mt-2 text-sm text-muted-foreground">Trades, fills, and dividends will show up here.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {events.map((event) => (
            <div key={event.id} className="flex items-center gap-3 px-5 py-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Activity className="h-4 w-4" />
              </div>
              <p className="min-w-0 flex-1 text-sm text-white">
                {formatActivity(event)}
                <span className="text-muted-foreground"> · {formatRelativeDate(event.timestamp)}</span>
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function formatActivity(event: ActivityEvent) {
  if (event.kind === "dividend") {
    return `Dividend ${event.symbol} ${formatAssetPrice(Math.abs(event.amount ?? 0), "stocks")}`;
  }

  const verb = event.side === "buy" ? "Bought" : "Sold";
  const qty = Number(event.qty ?? 0).toLocaleString();
  const assetClass = isCryptoSymbol(event.symbol) ? "crypto" : "stocks";
  const price = Number(event.price ?? 0);

  if (price > 0) {
    return `${verb} ${qty} ${event.symbol} @ ${formatAssetPrice(price, assetClass)}`;
  }

  return `${verb} ${qty} ${event.symbol}`;
}

function formatRelativeDate(value: string) {
  const date = new Date(value);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) return "Just now";
  if (diffMs < hour) return `${Math.floor(diffMs / minute)}m ago`;
  if (diffMs < day) return `${Math.floor(diffMs / hour)}h ago`;
  if (diffMs < 2 * day) return "Yesterday";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  }).format(date);
}
