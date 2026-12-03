import { NextResponse } from "next/server";

import { getOptionContractDetailData } from "@/lib/options-data";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol") ?? "";

  if (!symbol) {
    return NextResponse.json({ message: "Option symbol is required." }, { status: 400 });
  }

  try {
    return NextResponse.json(await getOptionContractDetailData(symbol));
  } catch (error) {
    logServerError(error, {
      route: "/api/options/contract",
      action: "GET",
      symbol,
    });

    return NextResponse.json({ message: "Option contract could not be loaded." }, { status: 500 });
  }
}
