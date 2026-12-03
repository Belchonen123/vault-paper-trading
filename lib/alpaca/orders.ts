import "server-only";

import { alpacaTradingFetch } from "@/lib/alpaca/client";
import type {
  AlpacaCancelOrderResponse,
  AlpacaOrder,
  GetOrdersParams,
  PlaceOrderInput,
} from "@/lib/alpaca/types";

/** Fetches paper orders with optional status, limit, and date filters. */
export async function getOrders(params: GetOrdersParams = {}): Promise<AlpacaOrder[]> {
  const searchParams = new URLSearchParams();

  if (params.status) searchParams.set("status", params.status);
  if (params.limit) searchParams.set("limit", String(params.limit));
  if (params.after) searchParams.set("after", params.after);
  if (params.until) searchParams.set("until", params.until);
  if (params.direction) searchParams.set("direction", params.direction);

  const suffix = searchParams.size ? `?${searchParams.toString()}` : "";
  return alpacaTradingFetch<AlpacaOrder[]>(`/v2/orders${suffix}`);
}

/** Fetches one paper order by Alpaca order ID. */
export async function getOrder(orderId: string): Promise<AlpacaOrder> {
  return alpacaTradingFetch<AlpacaOrder>(`/v2/orders/${encodeURIComponent(orderId)}`);
}

/** Submits a paper order for stocks or crypto using Alpaca's order endpoint. */
export async function placeOrder(input: PlaceOrderInput): Promise<AlpacaOrder> {
  if ((!input.qty && !input.notional) || (input.qty && input.notional)) {
    throw new Error("Provide exactly one of qty or notional.");
  }

  return alpacaTradingFetch<AlpacaOrder>("/v2/orders", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Cancels one pending order by Alpaca order ID. */
export async function cancelOrder(orderId: string): Promise<void> {
  await alpacaTradingFetch<void>(`/v2/orders/${encodeURIComponent(orderId)}`, {
    method: "DELETE",
  });
}

/** Cancels all cancellable open paper orders. */
export async function cancelAllOrders(): Promise<AlpacaCancelOrderResponse[]> {
  return alpacaTradingFetch<AlpacaCancelOrderResponse[]>("/v2/orders", {
    method: "DELETE",
  });
}
