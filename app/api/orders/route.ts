import { NextResponse } from "next/server";

import { fromRouteSymbol } from "@/lib/assets";
import { AlpacaError } from "@/lib/alpaca/errors";
import { cancelOrder, getOrders, placeOrder } from "@/lib/alpaca/orders";
import { placeOptionOrder } from "@/lib/alpaca/options";
import { invalidateAnalyticsCache } from "@/lib/analytics";
import type { AlpacaOrder, GetOrdersParams } from "@/lib/alpaca/types";
import { logServerError } from "@/lib/logger";
import { validateOrderRequest, type OrderRequestBody } from "@/lib/orders/validate";
import { checkRateLimit, clientAddress } from "@/lib/server/rate-limit";
import { recordAdminUsageEvent } from "@/lib/observability/admin-events";
import { trackServerEvent } from "@/lib/observability/events";

export const dynamic = "force-dynamic";

const rejectMessages: Record<string, string> = {
  "wash-trade": "Order rejected: potential wash trade detected.",
  "insufficient-buying-power": "Order rejected: insufficient buying power.",
  halted: "Order rejected: this symbol is currently halted.",
};

const tabStatus: Record<string, GetOrdersParams["status"]> = {
  all: "all",
  open: "open",
  filled: "closed",
  canceled: "closed",
};

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const tab = parseOrderTab(url.searchParams.get("tab"));
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50), 1), 50);
    const after = url.searchParams.get("after") ?? undefined;
    const status = tabStatus[tab];
    const query: GetOrdersParams = {
      status,
      limit,
      after,
      direction: "desc",
    };
    const [pageOrders, totalOrders] = await Promise.all([
      getOrders(query),
      getOrders({ status, limit: 500, direction: "desc" }),
    ]);
    const filteredPage = filterOrdersByTab(pageOrders, tab);
    const filteredTotal = filterOrdersByTab(totalOrders, tab);

    return NextResponse.json({
      orders: filteredPage,
      total: filteredTotal.length,
      nextCursor: getNextCursor(filteredPage),
      hasMore: filteredTotal.length > filteredPage.length + (after ? 1 : 0),
    });
  } catch (error) {
    logServerError(error, {
      route: "/api/orders",
      action: "GET",
      status: error instanceof AlpacaError ? error.httpStatus : undefined,
    });

    return NextResponse.json(
      { orders: [], total: 0, message: "Orders could not be loaded." },
      { status: error instanceof AlpacaError ? error.statusCode ?? 500 : 500 },
    );
  }
}

export async function POST(request: Request) {
  let body: OrderRequestBody = {};

  try {
    const url = new URL(request.url);
    const simulate = url.searchParams.get("simulate-order");
    body = (await request.json().catch(() => ({}))) as OrderRequestBody;

    if (simulate && rejectMessages[simulate]) {
      return NextResponse.json(
        { ok: false, message: rejectMessages[simulate] },
        { status: 422 },
      );
    }

    const limit = checkRateLimit(`orders:${clientAddress(request)}`, 20, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, message: "Too many orders in a short time. Wait a moment and try again." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }

    const validation = validateOrderRequest({
      ...body,
      symbol: typeof body.symbol === "string" ? safeRouteSymbol(body.symbol) : body.symbol,
    });
    if (!validation.ok) {
      return NextResponse.json({ ok: false, message: validation.message }, { status: 400 });
    }
    const ticket = validation.order;

    const key = process.env.APCA_API_KEY_ID;
    const secret = process.env.APCA_API_SECRET_KEY;

    if (!key || !secret) {
      return NextResponse.json({
        ok: true,
        message: "Paper order staged.",
      });
    }

    if (ticket.optionSymbol) {
      const order = await placeOptionOrder({
        option_symbol: ticket.optionSymbol,
        side: ticket.side,
        type: ticket.orderType,
        time_in_force: ticket.timeInForce === "gtc" ? "gtc" : "day",
        qty: ticket.qty ?? "1",
        limit_price: ticket.limitPrice,
      });

      invalidateAnalyticsCache();
      await trackOrderPlaced(ticket.optionSymbol, Number(ticket.qty ?? 1) * Number(ticket.limitPrice ?? 0) * 100);
      return NextResponse.json({ ok: true, message: "Option order submitted.", order });
    }

    const order = await placeOrder({
      symbol: ticket.symbol,
      side: ticket.side,
      type: ticket.orderType,
      time_in_force: ticket.timeInForce,
      qty: ticket.qty,
      notional: ticket.notional,
      limit_price: ticket.limitPrice,
    });

    invalidateAnalyticsCache();
    await trackOrderPlaced(
      ticket.symbol,
      Number(ticket.notional ?? 0) || Number(ticket.qty ?? 0) * Number(ticket.limitPrice ?? 0),
    );
    return NextResponse.json({ ok: true, message: "Paper order submitted.", order });
  } catch (error) {
    if (error instanceof AlpacaError) {
      return NextResponse.json(
        {
          ok: false,
          message: mapOrderError(error, typeof body.availableBuyingPower === "number" ? body.availableBuyingPower : undefined),
          status: error.status,
          payload: error.payload,
        },
        { status: error.statusCode ?? 500 },
      );
    }

    logServerError(error, {
      route: "/api/orders",
      action: "POST",
    });

    return NextResponse.json(
      { ok: false, message: "Order could not be submitted. Try again." },
      { status: 500 },
    );
  }
}

async function trackOrderPlaced(symbol: string, notional: number) {
  const userId = "paper-user";
  await Promise.all([
    trackServerEvent("first_trade_placed", userId, { symbol, notional }),
    recordAdminUsageEvent(userId, "order_placed", { symbol, notional }),
  ]);
}

export async function DELETE(request: Request) {
  try {
    const url = new URL(request.url);
    const orderId = url.searchParams.get("id");

    if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
      return NextResponse.json(
        { ok: false, message: "A valid order id is required." },
        { status: 400 },
      );
    }

    await cancelOrder(orderId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError(error, {
      route: "/api/orders",
      action: "DELETE",
      status: error instanceof AlpacaError ? error.httpStatus : undefined,
    });

    return NextResponse.json(
      { ok: false, message: "Order could not be canceled." },
      { status: error instanceof AlpacaError ? error.statusCode ?? 500 : 500 },
    );
  }
}

function mapOrderError(error: AlpacaError, availableBuyingPower?: number) {
  const rawMessage =
    error.payload && typeof error.payload === "object" && "message" in error.payload
      ? String((error.payload as { message?: unknown }).message ?? "")
      : error.message;
  const message = rawMessage.toLowerCase();

  if (error.statusCode === 403 || message.includes("buying power")) {
    return `Not enough buying power.${typeof availableBuyingPower === "number" ? ` Available: ${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(availableBuyingPower)}` : " Check available buying power and reduce the order size."}`;
  }

  if (error.statusCode === 422 && (message.includes("market") || message.includes("closed"))) {
    return "Market is closed. Submit as a limit order or wait until open.";
  }

  if (error.statusCode === 422 && (message.includes("qty") || message.includes("quantity"))) {
    return "Quantity must be a positive number.";
  }

  return rawMessage || "Order rejected by Alpaca.";
}

function safeRouteSymbol(symbol: string) {
  try {
    return fromRouteSymbol(symbol);
  } catch {
    return symbol;
  }
}

function parseOrderTab(value: string | null) {
  return value === "open" || value === "filled" || value === "canceled" ? value : "all";
}

function filterOrdersByTab(orders: AlpacaOrder[], tab: string) {
  const filtered = orders.filter((order) => {
    if (tab === "filled") {
      return order.status === "filled";
    }

    if (tab === "canceled") {
      return ["canceled", "expired"].includes(order.status);
    }

    return true;
  });

  return filtered.sort((left, right) => {
    const leftTime = new Date(left.submitted_at ?? left.created_at).getTime();
    const rightTime = new Date(right.submitted_at ?? right.created_at).getTime();

    return rightTime - leftTime;
  });
}

function getNextCursor(orders: AlpacaOrder[]) {
  const last = orders[orders.length - 1];

  return last?.submitted_at ?? last?.created_at ?? null;
}
