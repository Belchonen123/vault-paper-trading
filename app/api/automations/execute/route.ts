import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { evaluateAutomation } from "@/lib/automations/engine";
import type { AutomationAction, AutomationConfig } from "@/lib/automations/types";
import { placeOrder } from "@/lib/alpaca/orders";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      automation?: AutomationConfig;
      automationId?: string;
      scenario?: "current" | "price_drop" | "cash_rich";
    };
    if (!body.automation) {
      return NextResponse.json({ message: "Automation is required." }, { status: 400 });
    }

    const testResponse = await fetch(new URL("/api/automations/test", request.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ automation: body.automation, scenario: body.scenario ?? "current" }),
    });
    const testPayload = await testResponse.json();
    const result = testPayload.result as ReturnType<typeof evaluateAutomation>;
    const actionResults = [...result.actionResults];

    if (result.triggerFired && result.conditionsMet) {
      for (const action of body.automation.actions) {
        if (action.type === "order") {
          actionResults.push(await executeOrderAction(action, Boolean(body.scenario)));
        }
      }
    }

    const finalResult = { ...result, actionResults };
    if (body.automationId) {
      await recordRun(body.automationId, finalResult.conditionsMet, finalResult);
    }

    return NextResponse.json({ ok: true, result: finalResult });
  } catch (error) {
    logServerError(error, { route: "/api/automations/execute", action: "execute" });
    return NextResponse.json({ ok: false, message: "Automation execution failed." }, { status: 500 });
  }
}

async function executeOrderAction(action: Extract<AutomationAction, { type: "order" }>, simulated: boolean) {
  const key = process.env.APCA_API_KEY_ID;
  const secret = process.env.APCA_API_SECRET_KEY;
  const payload = {
    symbol: action.symbol,
    side: action.side,
    type: "market" as const,
    time_in_force: "day" as const,
    qty: action.quantityType === "shares" ? String(action.value) : undefined,
    notional: action.quantityType === "notional" ? String(action.value) : undefined,
  };

  if (simulated || !key || !secret || process.env.AUTOMATION_EXECUTE_LIVE !== "true") {
    return { actionId: action.id, ok: true, message: `Paper order staged: ${action.side} ${action.symbol}.` };
  }

  const order = await placeOrder(payload);
  return { actionId: action.id, ok: true, message: `Paper order submitted: ${order.id}.` };
}

async function recordRun(automationId: string, conditionsMet: boolean, actionResult: unknown) {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) return;
  const client = new ConvexHttpClient(url);
  await client.mutation(api.automations.recordManualRun, {
    automationId: automationId as Id<"automations">,
    conditionsMet,
    actionResult,
  }).catch(() => null);
}
