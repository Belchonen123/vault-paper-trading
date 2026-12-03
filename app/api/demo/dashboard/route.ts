import { NextResponse } from "next/server";

import { getDemoData } from "@/lib/demo/generator";
import { parsePortfolioRange } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  return NextResponse.json(getDemoData(parsePortfolioRange(searchParams.get("range"))).dashboard);
}
