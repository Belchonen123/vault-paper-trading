import { NextResponse } from "next/server";

import { getAccount } from "@/lib/alpaca/account";
import { AlpacaError } from "@/lib/alpaca/errors";
import { getMarketClock } from "@/lib/alpaca/market";
import { getPosition } from "@/lib/alpaca/positions";
import { fromRouteSymbol } from "@/lib/assets";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = fromRouteSymbol(searchParams.get("symbol") ?? "");
    const [account, clock, position] = await Promise.all([
      getAccount(),
      getMarketClock(),
      symbol
        ? getPosition(symbol).catch((error) => {
            if (error instanceof AlpacaError && error.statusCode === 404) {
              return null;
            }

            return null;
          })
        : Promise.resolve(null),
    ]);

    return NextResponse.json({
      buyingPower: account.buyingPower,
      cash: account.cash,
      positionQty: position?.qty ?? 0,
      clock,
    });
  } catch (error) {
    logServerError(error, {
      route: "/api/orders/context",
      action: "GET",
    });

    return NextResponse.json(
      {
        buyingPower: 0,
        cash: 0,
        positionQty: 0,
        clock: {
          timestamp: new Date().toISOString(),
          is_open: false,
          next_open: new Date().toISOString(),
          next_close: new Date().toISOString(),
        },
      },
      { status: 200 },
    );
  }
}
