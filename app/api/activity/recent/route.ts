import { NextResponse } from "next/server";

import { alpacaTradingFetch } from "@/lib/alpaca/client";
import { AlpacaError } from "@/lib/alpaca/errors";
import { getOrders } from "@/lib/alpaca/orders";
import type { AlpacaOrder } from "@/lib/alpaca/types";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

type AlpacaActivity = {
  id: string;
  activity_type: string;
  symbol?: string;
  qty?: string;
  price?: string;
  net_amount?: string;
  date?: string;
  transaction_time?: string;
};

export type RecentActivityEvent = {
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

export async function GET() {
  try {
    const [orders, activities] = await Promise.all([
      getOrders({ status: "all", limit: 10, direction: "desc" }),
      getActivities().catch(() => []),
    ]);
    const events = [
      ...orders.slice(0, 10).map(orderToEvent),
      ...activities.filter((activity) => activity.activity_type === "DIV").map(activityToEvent),
    ]
      .filter(Boolean)
      .sort((left, right) => new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime())
      .slice(0, 5);

    return NextResponse.json({ events });
  } catch (error) {
    logServerError(error, {
      route: "/api/activity/recent",
      action: "GET",
      status: error instanceof AlpacaError ? error.httpStatus : undefined,
    });

    return NextResponse.json({ events: [] }, { status: 500 });
  }
}

async function getActivities() {
  return alpacaTradingFetch<AlpacaActivity[]>(
    "/v2/account/activities?activity_types=DIV&direction=desc&page_size=5",
  );
}

function orderToEvent(order: AlpacaOrder): RecentActivityEvent {
  return {
    id: order.id,
    kind: "order",
    symbol: order.symbol,
    side: order.side,
    qty: Number(order.filled_qty || order.qty || 0),
    price: Number(order.filled_avg_price ?? order.limit_price ?? 0),
    status: order.status,
    timestamp: order.filled_at ?? order.submitted_at ?? order.created_at,
  };
}

function activityToEvent(activity: AlpacaActivity): RecentActivityEvent {
  return {
    id: activity.id,
    kind: "dividend",
    symbol: activity.symbol ?? "Dividend",
    amount: Number(activity.net_amount ?? 0),
    timestamp: activity.transaction_time ?? activity.date ?? new Date().toISOString(),
  };
}
