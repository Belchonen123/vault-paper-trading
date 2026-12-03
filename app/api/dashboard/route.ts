import { NextResponse } from "next/server";

import {
  getDashboardSnapshot,
  parseDashboardSimulation,
  parsePortfolioRange,
} from "@/lib/dashboard-data";
import { parseAssetClass } from "@/lib/assets";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const range = parsePortfolioRange(searchParams.get("range"));
    const simulate = parseDashboardSimulation(searchParams.get("simulate"));
    const assetClass = parseAssetClass(searchParams.get("asset"));
    const snapshot = await getDashboardSnapshot(range, simulate, assetClass);

    return NextResponse.json(snapshot);
  } catch (error) {
    logServerError(error, {
      route: "/api/dashboard",
      action: "GET",
    });

    return NextResponse.json(
      { message: "Dashboard data is temporarily unavailable." },
      { status: 503 },
    );
  }
}
