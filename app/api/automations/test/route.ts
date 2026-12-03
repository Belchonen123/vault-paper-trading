import { NextResponse } from "next/server";

import { evaluateAutomation } from "@/lib/automations/engine";
import type { AutomationConfig, AutomationMarketContext } from "@/lib/automations/types";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      automation?: AutomationConfig;
      scenario?: "current" | "price_drop" | "cash_rich";
    };
    if (!body.automation) {
      return NextResponse.json({ message: "Automation is required." }, { status: 400 });
    }

    const context = buildContext(body.scenario ?? "current", body.automation);
    const result = evaluateAutomation(body.automation, context, { forceTrigger: body.scenario === "price_drop" });

    return NextResponse.json({ ok: true, result, context });
  } catch (error) {
    logServerError(error, { route: "/api/automations/test", action: "test" });
    return NextResponse.json({ ok: false, message: "Automation test failed." }, { status: 500 });
  }
}

function buildContext(scenario: "current" | "price_drop" | "cash_rich", automation: AutomationConfig): AutomationMarketContext {
  const symbols = new Set<string>();
  if ("symbol" in automation.trigger) symbols.add(String(automation.trigger.symbol));
  automation.conditions.forEach((condition) => {
    if ("symbol" in condition) symbols.add(String(condition.symbol));
  });
  automation.actions.forEach((action) => {
    if ("symbol" in action) symbols.add(String(action.symbol));
  });

  const prices = Object.fromEntries(Array.from(symbols).map((symbol) => [
    symbol,
    {
      price: symbol === "AAPL" ? 190 : symbol === "SPY" ? 510 : 100,
      dayChangePercent: scenario === "price_drop" ? -5.2 : symbol === "SPY" ? -2.2 : -0.8,
      rsi: scenario === "price_drop" ? 28 : 52,
      sma: symbol === "AAPL" ? 188 : 100,
    },
  ]));

  return {
    prices,
    positions: {
      AAPL: { qty: 20, marketValue: 3800, unrealizedPlPercent: scenario === "price_drop" ? -6 : 22 },
      SPY: { qty: 4, marketValue: 2040, unrealizedPlPercent: -1.4 },
    },
    account: {
      cash: scenario === "cash_rich" ? 25000 : 7500,
      buyingPower: scenario === "cash_rich" ? 50000 : 15000,
      equity: 125000,
    },
    now: new Date().toISOString(),
    marketOpen: true,
    newsKeywords: { AAPL: ["earnings", "iphone"] },
  };
}
