"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import type { AlpacaOrder } from "@/lib/alpaca/types";
import { formatAssetPrice, isCryptoSymbol, toRouteSymbol } from "@/lib/assets";

const tabs = ["all", "open", "filled", "canceled"] as const;

export function DemoOrdersClient({ initialOrders }: { initialOrders: AlpacaOrder[] }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("all");
  const [visibleOrders, setVisibleOrders] = useState(initialOrders);
  const orders = useMemo(() => visibleOrders.filter((order) => {
    if (tab === "open") return ["new", "accepted", "pending_new"].includes(order.status);
    if (tab === "filled") return order.status === "filled";
    if (tab === "canceled") return ["canceled", "expired"].includes(order.status);
    return true;
  }), [tab, visibleOrders]);

  useEffect(() => {
    const stored = window.sessionStorage.getItem("vault-demo-orders");
    if (!stored) {
      return;
    }

    try {
      const parsed = JSON.parse(stored) as AlpacaOrder[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        setVisibleOrders((current) => {
          const seen = new Set(current.map((order) => order.id));
          return [...parsed.filter((order) => !seen.has(order.id)), ...current];
        });
      }
    } catch {
      window.sessionStorage.removeItem("vault-demo-orders");
    }
  }, []);

  function simulateOrder() {
    const now = new Date().toISOString();
    const order: AlpacaOrder = {
      id: `demo-session-${Date.now()}`,
      client_order_id: `demo-session-${Date.now()}`,
      created_at: now,
      updated_at: now,
      submitted_at: now,
      filled_at: now,
      expired_at: null,
      canceled_at: null,
      failed_at: null,
      replaced_at: null,
      replaced_by: null,
      replaces: null,
      asset_id: "demo-aapl",
      symbol: "AAPL",
      asset_class: "us_equity",
      notional: null,
      qty: "5",
      filled_qty: "5",
      filled_avg_price: "198.42",
      order_class: "",
      order_type: "market",
      type: "market",
      side: "buy",
      time_in_force: "day",
      limit_price: null,
      stop_price: null,
      status: "filled",
      extended_hours: false,
    };

    setVisibleOrders((current) => {
      const next = [order, ...current];
      const sessionOrders = next.filter((item) => item.id.startsWith("demo-session-"));
      window.sessionStorage.setItem("vault-demo-orders", JSON.stringify(sessionOrders));
      return next;
    });
  }

  return (
    <main className="min-h-screen bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">Demo</p>
            <h1 className="mt-1 text-3xl font-semibold text-white">Orders</h1>
          </div>
          <Link className="text-sm font-medium text-primary" href="/demo">Back to demo</Link>
        </header>
        <div className="mt-5 grid grid-cols-4 gap-1 rounded-lg border border-border bg-card p-1">
          {tabs.map((item) => <button key={item} className={tab === item ? "min-h-11 rounded-md bg-primary text-sm font-medium text-primary-foreground" : "min-h-11 rounded-md text-sm font-medium text-muted-foreground"} onClick={() => setTab(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}
        </div>
        <section className="mt-5 overflow-hidden rounded-lg border border-border bg-card">
          {orders.map((order) => (
            <Link key={order.id} href={`/demo/stocks/${toRouteSymbol(order.symbol)}`} className="grid gap-2 border-b border-border p-4 transition hover:bg-white/[0.03] sm:grid-cols-[1fr_auto]">
              <div>
                <p className="text-xl font-semibold text-white">{order.symbol} <span className={order.side === "buy" ? "rounded-full bg-primary/15 px-2 py-1 text-xs text-primary" : "rounded-full bg-[#FF5000]/15 px-2 py-1 text-xs text-[#FF5000]"}>{order.side.toUpperCase()}</span></p>
                <p className="mt-2 text-sm text-muted-foreground">{order.qty} qty - {order.type} {order.limit_price ? `limit ${formatAssetPrice(Number(order.limit_price), isCryptoSymbol(order.symbol) ? "crypto" : "stocks")}` : ""}</p>
              </div>
              <div className="text-sm text-muted-foreground sm:text-right">
                <p className="font-medium text-white">{order.status}</p>
                <p>{new Date(order.submitted_at ?? order.created_at).toLocaleDateString()}</p>
              </div>
            </Link>
          ))}
          <div className="flex items-center justify-between p-4">
            <p className="text-sm text-muted-foreground">Showing {orders.length} demo orders</p>
            <Button variant="outline" onClick={simulateOrder}>Simulate new order</Button>
          </div>
        </section>
      </div>
    </main>
  );
}
