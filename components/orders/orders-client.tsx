"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast-provider";
import { formatAssetPrice, isCryptoSymbol, toRouteSymbol } from "@/lib/assets";
import { cn } from "@/lib/utils";

type OrderSide = "buy" | "sell";
type Order = {
  id: string;
  symbol: string;
  side: OrderSide;
  qty: string | null;
  filled_qty: string;
  notional: string | null;
  type: string;
  order_type: string;
  limit_price: string | null;
  status: string;
  filled_avg_price: string | null;
  submitted_at: string | null;
  created_at: string;
  filled_at: string | null;
};

type OrdersResponse = {
  orders: Order[];
  total: number;
  nextCursor: string | null;
};

type OrderTab = "all" | "open" | "filled" | "canceled";

const tabs: Array<{ value: OrderTab; label: string }> = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "filled", label: "Filled" },
  { value: "canceled", label: "Canceled" },
];

export function OrdersClient({ initialTab }: { initialTab: OrderTab }) {
  const router = useRouter();
  const [tab, setTab] = useState<OrderTab>(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelingIds, setCancelingIds] = useState<Set<string>>(new Set());

  const loadOrders = useCallback(async (nextTab: OrderTab, cursor?: string | null) => {
    const params = new URLSearchParams({
      tab: nextTab,
      limit: "50",
    });

    if (cursor) {
      params.set("after", cursor);
    }

    const response = await fetch(`/api/orders?${params.toString()}`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Orders could not be loaded.");
    }

    return (await response.json()) as OrdersResponse;
  }, []);

  const refresh = useCallback(async (nextTab = tab) => {
    setIsLoading(true);
    try {
      const data = await loadOrders(nextTab);
      setOrders(dedupeOrders(data.orders));
      setTotal(data.total);
      setNextCursor(data.nextCursor);
    } finally {
      setIsLoading(false);
    }
  }, [loadOrders, tab]);

  useEffect(() => {
    void refresh(tab);
  }, [refresh, tab]);

  useEffect(() => {
    const events = new EventSource("/api/orders/stream");

    events.addEventListener("trade_update", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        data?: { event?: string; order?: Order; price?: string };
      };
      const order = payload.data?.order;
      const eventName = payload.data?.event;

      if (!order) {
        return;
      }

      setOrders((current) => applyOrderUpdate(current, order, tab));

      if (eventName === "fill" || eventName === "canceled" || eventName === "rejected") {
        const action = order.side === "buy" ? "buy" : "sell";
        const price = Number(payload.data?.price ?? order.filled_avg_price ?? 0);
        showToast(
          eventName === "fill" ? "Order filled" : eventName === "canceled" ? "Order canceled" : "Order rejected",
          eventName === "fill"
            ? `Your ${order.symbol} ${action} order filled at ${formatAssetPrice(price, isCryptoSymbol(order.symbol) ? "crypto" : "stocks")}.`
            : `${order.symbol} ${action} order ${eventName}.`,
        );
      }
    });

    return () => events.close();
  }, [tab]);

  async function handleTabChange(nextTab: OrderTab) {
    setTab(nextTab);
    router.replace(`/dashboard/orders?tab=${nextTab}`, { scroll: false });
  }

  async function loadMore() {
    if (!nextCursor) {
      return;
    }

    setIsLoadingMore(true);
    try {
      const data = await loadOrders(tab, nextCursor);
      setOrders((current) => dedupeOrders([...current, ...data.orders]));
      setTotal(data.total);
      setNextCursor(data.nextCursor);
    } finally {
      setIsLoadingMore(false);
    }
  }

  async function confirmCancel() {
    if (!cancelTarget) {
      return;
    }

    const target = cancelTarget;
    const previousOrders = orders;
    setCancelingIds((current) => new Set(current).add(target.id));
    setCancelTarget(null);
    setOrders((current) =>
      current.map((order) =>
        order.id === target.id ? { ...order, status: "pending_cancel" } : order,
      ),
    );

    try {
      const response = await fetch(`/api/orders?id=${encodeURIComponent(target.id)}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Cancel failed.");
      }

      setOrders((current) =>
        current.map((order) =>
          order.id === target.id ? { ...order, status: "canceled" } : order,
        ),
      );
      showToast("Order canceled", `${target.symbol} order canceled.`);
    } catch {
      setOrders(previousOrders);
      showToast("Cancel failed", "The order is still active. Try again.");
    } finally {
      setCancelingIds((current) => {
        const next = new Set(current);
        next.delete(target.id);
        return next;
      });
    }
  }

  const empty = !isLoading && orders.length === 0;

  return (
    <main className="min-h-screen bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Dashboard</p>
            <h1 className="mt-1 text-3xl font-semibold text-white">Orders</h1>
          </div>
          <Link className="text-sm font-medium text-primary" href="/dashboard">
            Back to dashboard
          </Link>
        </header>

        <div className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-card p-1">
          {tabs.map((item) => (
            <button
              key={item.value}
              className={cn(
                "min-h-11 rounded-md text-sm font-medium transition active:scale-[0.97]",
                tab === item.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white",
              )}
              type="button"
              onClick={() => void handleTabChange(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <section className="overflow-hidden rounded-lg border border-border bg-card">
          {isLoading ? (
            <OrderSkeleton />
          ) : empty ? (
            <OrdersEmptyState tab={tab} />
          ) : (
            <div>
              {orders.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  isCanceling={cancelingIds.has(order.id)}
                  onCancel={() => setCancelTarget(order)}
                />
              ))}
              {isLoadingMore ? <OrderSkeletonRow /> : null}
              <div className="flex flex-col gap-3 border-t border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  Showing {orders.length} of {total || orders.length}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isLoadingMore || !nextCursor || orders.length >= total}
                  onClick={() => void loadMore()}
                >
                  {isLoadingMore ? "Loading..." : "Load more"}
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>

      {cancelTarget ? (
        <CancelModal
          order={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onConfirm={confirmCancel}
        />
      ) : null}
    </main>
  );
}

function OrderRow({
  order,
  isCanceling,
  onCancel,
}: {
  order: Order;
  isCanceling: boolean;
  onCancel: () => void;
}) {
  const touchStart = useRef<number | null>(null);
  const isOpen = isOpenOrder(order.status);
  const submittedAt = order.submitted_at ?? order.created_at;
  const assetClass = isCryptoSymbol(order.symbol) ? "crypto" : "stocks";

  return (
    <div
      className="grid gap-3 border-b border-border p-4 transition hover:bg-white/[0.03] sm:grid-cols-[1fr_auto] sm:items-center"
      tabIndex={0}
      onTouchStart={(event) => {
        touchStart.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        if (!isOpen || touchStart.current === null) {
          return;
        }
        const end = event.changedTouches[0]?.clientX ?? touchStart.current;
        if (touchStart.current - end > 80) {
          onCancel();
        }
      }}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            className="text-xl font-semibold text-white hover:text-primary"
            href={`/stocks/${toRouteSymbol(order.symbol)}`}
          >
            {order.symbol}
          </Link>
          <SideBadge side={order.side} />
          <StatusBadge status={order.status} />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>{formatQty(order)} {formatOrderType(order.type || order.order_type)}</span>
          {order.limit_price ? (
            <span>Limit {formatAssetPrice(Number(order.limit_price), assetClass)}</span>
          ) : null}
          {order.filled_avg_price ? (
            <span>Avg fill {formatAssetPrice(Number(order.filled_avg_price), assetClass)}</span>
          ) : null}
          {Number(order.filled_qty) > 0 ? <span>Filled {order.filled_qty}</span> : null}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{formatRelativeDate(submittedAt)}</p>
      </div>
      {isOpen ? (
        <button
          className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:border-[#FF5000]/50 hover:text-[#FF5000] active:scale-[0.97]"
          type="button"
          aria-label={`Cancel ${order.symbol} order`}
          disabled={isCanceling}
          onClick={onCancel}
        >
          <X className="h-5 w-5" />
        </button>
      ) : null}
    </div>
  );
}

function CancelModal({
  order,
  onClose,
  onConfirm,
}: {
  order: Order;
  onClose: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <div
        className="w-full max-w-sm rounded-lg border border-border bg-card p-5 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-order-title"
      >
        <h2 id="cancel-order-title" className="text-lg font-semibold text-white">Cancel this order?</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This will request cancellation for your {order.symbol} {order.side} order.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" onClick={onClose}>
            Keep order
          </Button>
          <Button type="button" className="bg-[#FF5000] text-white hover:bg-[#FF5000]/90" onClick={onConfirm}>
            Cancel order
          </Button>
        </div>
      </div>
    </div>
  );
}

function OrdersEmptyState({ tab }: { tab: OrderTab }) {
  const copy = {
    all: {
      icon: Search,
      headline: "No orders yet",
      body: "Place your first trade to see history here.",
    },
    open: {
      icon: Clock3,
      headline: "No open orders",
      body: "All your active orders will show up here.",
    },
    filled: {
      icon: CheckCircle2,
      headline: "No filled orders yet",
      body: "Completed orders will appear here after Alpaca fills them.",
    },
    canceled: {
      icon: X,
      headline: "No canceled orders",
      body: "Canceled and expired orders will appear here.",
    },
  }[tab];
  const Icon = copy.icon;

  return (
    <div className="flex min-h-80 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-white">{copy.headline}</h2>
      <p className="mt-2 max-w-md text-muted-foreground">{copy.body}</p>
      {tab === "all" ? (
        <Link
          href="/search"
          className="mt-5 inline-flex h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition active:scale-[0.97]"
        >
          Search stocks
        </Link>
      ) : null}
    </div>
  );
}

function OrderSkeleton() {
  return (
    <div>
      {Array.from({ length: 6 }).map((_, index) => (
        <OrderSkeletonRow key={index} />
      ))}
    </div>
  );
}

function OrderSkeletonRow() {
  return (
    <div className="border-b border-border p-4">
      <div className="h-6 w-40 animate-pulse rounded bg-white/10" />
      <div className="mt-3 h-4 w-72 max-w-full animate-pulse rounded bg-white/10" />
      <div className="mt-3 h-3 w-24 animate-pulse rounded bg-white/10" />
    </div>
  );
}

function SideBadge({ side }: { side: OrderSide }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-xs font-semibold",
        side === "buy" ? "bg-primary/15 text-primary" : "bg-[#FF5000]/15 text-[#FF5000]",
      )}
    >
      {side.toUpperCase()}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", statusClass(status))}>
      {formatStatus(status)}
    </span>
  );
}

function statusClass(status: string) {
  if (isOpenOrder(status)) return "bg-[#FFB020]/15 text-[#FFB020]";
  if (status === "filled") return "bg-primary/15 text-primary";
  if (status === "rejected" || status === "suspended") return "bg-[#FF5000]/15 text-[#FF5000]";
  return "bg-white/10 text-muted-foreground";
}

function isOpenOrder(status: string) {
  return ["new", "accepted", "pending_new", "partially_filled", "pending_cancel"].includes(status);
}

function formatOrderType(type: string) {
  return type.replace("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatStatus(status: string) {
  if (status === "pending_cancel") return "Canceling";
  return status.replace("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatQty(order: Order) {
  if (order.notional) {
    return `${formatAssetPrice(Number(order.notional), isCryptoSymbol(order.symbol) ? "crypto" : "stocks")} notional`;
  }

  return `${Number(order.qty ?? order.filled_qty ?? 0).toLocaleString()} qty`;
}

function dedupeOrders(orders: Order[]) {
  return Array.from(new Map(orders.map((order) => [order.id, order])).values()).sort(
    (left, right) =>
      new Date(right.submitted_at ?? right.created_at).getTime() -
      new Date(left.submitted_at ?? left.created_at).getTime(),
  );
}

function applyOrderUpdate(orders: Order[], order: Order, tab: OrderTab) {
  const next = dedupeOrders([order, ...orders.filter((item) => item.id !== order.id)]);

  if (tab === "open") return next.filter((item) => isOpenOrder(item.status));
  if (tab === "filled") return next.filter((item) => item.status === "filled");
  if (tab === "canceled") return next.filter((item) => ["canceled", "expired"].includes(item.status));
  return next;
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
