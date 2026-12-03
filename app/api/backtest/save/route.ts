import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";

import { api } from "@/convex/_generated/api";
import type { StrategyType } from "@/lib/backtest/types";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      strategyType?: StrategyType;
      params?: unknown;
      symbol?: string;
      initialCapital?: number;
    };
    const url = process.env.NEXT_PUBLIC_CONVEX_URL;
    if (!url) {
      return NextResponse.json({ ok: false, message: "Convex is not configured." }, { status: 503 });
    }

    const client = new ConvexHttpClient(url);
    const id = await client.mutation(api.backtests.saveStrategy, {
      userId: "demo-user",
      name: body.name?.trim() || `${body.symbol ?? "AAPL"} strategy`,
      strategyType: body.strategyType ?? "buy-and-hold",
      params: body.params ?? {},
      symbol: body.symbol ?? "AAPL",
      initialCapital: Number(body.initialCapital ?? 10_000),
    });

    return NextResponse.json({ ok: true, id });
  } catch (error) {
    logServerError(error, { route: "/api/backtest/save", action: "save" });
    return NextResponse.json({ ok: false, message: "Strategy could not be saved." }, { status: 500 });
  }
}
