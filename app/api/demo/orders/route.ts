import { NextResponse } from "next/server";

import { getDemoData } from "@/lib/demo/generator";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const tab = searchParams.get("tab") ?? "all";
  const limit = Number(searchParams.get("limit") ?? 50);
  const after = searchParams.get("after");
  const all = getDemoData().orders.filter((order) => {
    if (tab === "open") return ["new", "accepted", "pending_new", "partially_filled"].includes(order.status);
    if (tab === "filled") return order.status === "filled";
    if (tab === "canceled") return ["canceled", "expired"].includes(order.status);
    return true;
  });
  const start = after ? Math.max(0, all.findIndex((order) => order.submitted_at === after) + 1) : 0;
  const orders = all.slice(start, start + limit);

  return NextResponse.json({
    orders,
    total: all.length,
    nextCursor: start + limit < all.length ? orders.at(-1)?.submitted_at ?? null : null,
  });
}
