import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";

import { api } from "@/convex/_generated/api";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const url = process.env.NEXT_PUBLIC_CONVEX_URL;
    if (!url) {
      return NextResponse.json({ strategies: [] });
    }

    const client = new ConvexHttpClient(url);
    const strategies = await client.query(api.backtests.listSavedStrategies, { userId: "demo-user" });
    return NextResponse.json({ strategies });
  } catch (error) {
    logServerError(error, { route: "/api/backtest/saved", action: "list" });
    return NextResponse.json({ strategies: [] });
  }
}
