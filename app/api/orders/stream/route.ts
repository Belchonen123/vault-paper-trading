import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";

import { api } from "@/convex/_generated/api";
import { getAlpacaCredentials } from "@/lib/alpaca/client";
import { sendNotificationEmail } from "@/lib/email/send";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

const encoder = new TextEncoder();
const userId = "demo-user";

export async function GET() {
  let credentials: ReturnType<typeof getAlpacaCredentials>;

  try {
    credentials = getAlpacaCredentials();
  } catch {
    return NextResponse.json(
      { message: "Alpaca keys are not configured." },
      { status: 503 },
    );
  }

  const stream = new ReadableStream({
    start(controller) {
      let socket: WebSocket | null = null;
      let keepAlive: ReturnType<typeof setInterval> | null = null;

      function send(event: string, data: unknown) {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      }

      try {
        socket = new WebSocket("wss://paper-api.alpaca.markets/stream");
      } catch (error) {
        logServerError(error, { route: "/api/orders/stream", action: "connect" });
        send("status", { status: "offline" });
        controller.close();
        return;
      }

      keepAlive = setInterval(() => send("ping", { at: new Date().toISOString() }), 25_000);

      socket.addEventListener("open", () => {
        socket?.send(
          JSON.stringify({
            action: "authenticate",
            data: {
              key_id: credentials.apiKeyId,
              secret_key: credentials.secretKey,
            },
          }),
        );
      });

      socket.addEventListener("message", (event) => {
        let payload: unknown;

        try {
          payload = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (isAuthSuccess(payload)) {
          socket?.send(
            JSON.stringify({
              action: "listen",
              data: { streams: ["trade_updates"] },
            }),
          );
          send("status", { status: "live" });
          return;
        }

        if (isTradeUpdate(payload)) {
          send("trade_update", payload);
          void persistTradeUpdate(payload);
        }
      });

      socket.addEventListener("close", () => {
        if (keepAlive) clearInterval(keepAlive);
        send("status", { status: "offline" });
        controller.close();
      });

      socket.addEventListener("error", (error) => {
        logServerError(error, { route: "/api/orders/stream", action: "socket" });
        if (keepAlive) clearInterval(keepAlive);
        send("status", { status: "offline" });
        controller.close();
      });

      return () => {
        if (keepAlive) clearInterval(keepAlive);
        socket?.close();
      };
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream",
    },
  });
}

function isAuthSuccess(payload: unknown) {
  return (
    payload &&
    typeof payload === "object" &&
    "stream" in payload &&
    (payload as { stream?: unknown }).stream === "authorization" &&
    (payload as { data?: { status?: unknown } }).data?.status === "authorized"
  );
}

function isTradeUpdate(payload: unknown) {
  return (
    payload &&
    typeof payload === "object" &&
    "stream" in payload &&
    (payload as { stream?: unknown }).stream === "trade_updates"
  );
}

async function persistTradeUpdate(payload: unknown) {
  const update = payload as {
    data?: {
      event?: string;
      order?: {
        id?: string;
        symbol?: string;
        side?: string;
        filled_qty?: string | null;
        qty?: string | null;
        filled_avg_price?: string | null;
        limit_price?: string | null;
      };
      price?: string;
    };
  };
  const event = update.data?.event;
  const order = update.data?.order;

  if (event !== "fill" || !order?.symbol) {
    return;
  }

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) return;

  try {
    const client = new ConvexHttpClient(convexUrl);
    const price = Number(update.data?.price ?? order.filled_avg_price ?? order.limit_price ?? 0);
    const qty = Number(order.filled_qty ?? order.qty ?? 0);
    const id = await client.mutation(api.notifications.createOrderFillNotification, {
      userId,
      symbol: order.symbol,
      side: order.side ?? "trade",
      qty,
      price,
      orderId: order.id,
    });
    const preferences = await client.query(api.notifications.getPreferences, { userId });

    if (preferences.emailEnabled && preferences.emailAddress && preferences.alertTypes.includes("order_fill")) {
      await sendNotificationEmail({
        to: preferences.emailAddress,
        type: "order_fill",
        title: `${order.symbol} order filled`,
        body: `Your ${order.symbol} ${order.side ?? "trade"} order filled at ${price ? `$${price.toFixed(2)}` : "the market price"}.`,
      });
    }

    return id;
  } catch (error) {
    logServerError(error, { route: "/api/orders/stream", action: "persist-trade-update" });
  }
}
