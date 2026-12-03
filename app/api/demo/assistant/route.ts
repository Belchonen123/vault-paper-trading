import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";

import { ASSISTANT_MODEL, CHAT_MAX_TOKENS, REFUSAL_MESSAGE } from "@/lib/ai/models";
import { getDemoData } from "@/lib/demo/generator";
import { logServerError } from "@/lib/logger";
import { trackServerEvent } from "@/lib/observability/events";
import { checkRateLimit, clientAddress } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { message?: string };
  const rawMessage = (typeof body.message === "string" ? body.message : "").trim().slice(0, 1000);
  const message = rawMessage.toLowerCase();
  const data = getDemoData();
  const top = [...data.dashboard.positions].sort((a, b) => b.marketValue - a.marketValue)[0];
  const best = data.analytics.bestTrades[0];
  const worst = data.analytics.worstTrades[0];

  await trackServerEvent("demo_started", "demo-visitor", { route: "/demo/assistant", action: "assistant_message" });
  await trackServerEvent("assistant_message_sent", "demo-visitor", { mode: "demo" });

  // The demo is open to anyone, so the model is only called a few times a
  // minute per address; past that the scripted answers below take over.
  const withinLimit = checkRateLimit(`demo-assistant:${clientAddress(request)}`, 6, 60_000).allowed;

  if (process.env.ANTHROPIC_API_KEY && rawMessage && withinLimit) {
    const answer = await askClaude(rawMessage).catch((error) => {
      logServerError(error, { route: "/api/demo/assistant", action: "askClaude" });
      return null;
    });
    if (answer) {
      return NextResponse.json({ answer });
    }
  }

  let answer = `This demo portfolio has ${data.dashboard.positions.length} open positions, ${data.orders.length} recent orders, and a total value of ${money(data.dashboard.account.equity)}. It is demo data, so treat it as a product walkthrough rather than advice.`;

  if (message.includes("biggest") || message.includes("largest")) {
    answer = `The biggest demo position is ${top.symbol}, worth ${money(top.marketValue)}. Its unrealized P&L is ${signed(top.totalPl)}, which makes it a useful concentration example for the assistant.`;
  } else if (message.includes("best") || message.includes("worst")) {
    answer = `Best closed trade: ${best.symbol} at ${signed(best.pnl)}. Worst closed trade: ${worst.symbol} at ${signed(worst.pnl)}. The demo intentionally includes both winners and losers so analytics feel realistic.`;
  } else if (message.includes("concentrated") || message.includes("sector")) {
    answer = `The demo portfolio is most concentrated in ${data.analytics.sectors[0].sector} at ${percent(data.analytics.sectors[0].percent)}. A real assistant can use this to coach diversification without telling the user what to buy or sell.`;
  } else if (message.includes("buy") || message.includes("sell")) {
    answer = "I can explain the demo portfolio and suggest research directions, but I cannot tell you to buy or sell a security.";
  }

  return NextResponse.json({ answer });
}

async function askClaude(message: string) {
  const data = getDemoData();
  const positions = data.dashboard.positions
    .map((position) => `${position.symbol}, value ${money(position.marketValue)}, total P&L ${signed(position.totalPl)}`)
    .join("\n");
  const recentOrders = data.orders
    .slice(0, 12)
    .map((order) => `${order.side} ${order.qty ?? order.notional} ${order.symbol} ${order.status} ${order.filled_avg_price ? `@ ${order.filled_avg_price}` : ""}`)
    .join("\n");
  const watchlists = data.watchlists.map((watchlist) => `${watchlist.name}: ${watchlist.symbols.join(", ")}`).join("\n");

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const response = await anthropic.messages.create({
    model: ASSISTANT_MODEL,
    max_tokens: CHAT_MAX_TOKENS,
    output_config: { effort: "low" },
    system: `You are the Vault portfolio assistant in public demo mode. This is simulated paper-trading data, not a real user account.

Current demo portfolio:
Total equity: ${money(data.dashboard.account.equity)}
Cash: ${money(data.dashboard.account.cash)}
Buying power: ${money(data.dashboard.account.buyingPower)}

Open positions:
${positions}

Recent activity:
${recentOrders}

Watchlists:
${watchlists}

You can explain positions, P&L, concentration, trading behavior, and financial concepts. You cannot recommend buying or selling anything, predict future prices, or give tax/legal advice. Be concise, grounded in the demo data, and clear that this is illustrative.`,
    messages: [{ role: "user", content: message }],
  });

  if (response.stop_reason === "refusal") {
    return REFUSAL_MESSAGE;
  }

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();

  return text || null;
}

function money(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}
function signed(value: number) {
  return `${value >= 0 ? "+" : "-"}${money(Math.abs(value))}`;
}
function percent(value: number) {
  return new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 }).format(value);
}
