import "server-only";

import { ConvexHttpClient } from "convex/browser";

import { api } from "@/convex/_generated/api";
import { getAccount, getPortfolioHistory } from "@/lib/alpaca/account";
import { getOrders } from "@/lib/alpaca/orders";
import { getPositions } from "@/lib/alpaca/positions";
import { getMarketStatus } from "@/lib/market-status";
import { formatAssetPrice } from "@/lib/assets";
import type { AlpacaOrder, Position } from "@/lib/alpaca/types";

const DEFAULT_USER_ID = "demo-user";

export type AssistantContext = {
  systemPrompt: string;
  quota: {
    used: number;
    remaining: number;
    limit: number;
  };
};

/** Builds a bounded system prompt grounded in current portfolio, orders, history, and watchlists. */
export async function buildAssistantContext(userId = DEFAULT_USER_ID, firstName = "Trader"): Promise<AssistantContext> {
  const [account, positions, orders, history, market, watchlists, quotaUsed] = await Promise.all([
    getAccount(),
    getPositions(),
    getOrders({ status: "closed", limit: 100, direction: "desc" }),
    getPortfolioHistory("1M"),
    getMarketStatus(),
    getWatchlists(userId),
    countMessagesToday(userId),
  ]);
  const filledOrders = orders.filter((order) => order.status === "filled").slice(0, 50);
  const limit = 50;
  const systemPrompt = `You are a portfolio assistant for ${firstName}, who is using a paper-trading account.
Today is ${new Date().toLocaleDateString("en-US", { dateStyle: "full" })}. Market is currently ${market.isOpen ? "open" : "closed"}.
The user's current portfolio:

Total equity: ${formatMoney(account.equity)}
Cash: ${formatMoney(account.cash)}
Buying power: ${formatMoney(account.buyingPower)}
Open positions:
${positionsToCsv(positions)}

Recent activity (last 30 days):

${ordersToSummary(filledOrders)}

Portfolio history summary:
${historySummary(history)}

Active watchlists:

${watchlistsToSummary(watchlists)}

You answer questions about THIS portfolio. You can:

Explain positions and P&L
Identify concentration or diversification issues
Spot patterns in trading behavior
Educate on financial concepts
Suggest research directions (NEVER give buy/sell recommendations)

You CANNOT:

Predict future prices
Tell the user to buy or sell anything
Provide tax or legal advice
Make claims you can't ground in the provided data

If asked something outside your scope, say so directly. Be concise. This is paper trading, so be a thoughtful coach, not a hype man.`;

  return {
    systemPrompt,
    quota: {
      used: quotaUsed,
      remaining: Math.max(0, limit - quotaUsed),
      limit,
    },
  };
}

function getConvexHttpClient() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;

  if (!url) {
    return null;
  }

  return new ConvexHttpClient(url);
}

async function getWatchlists(userId: string) {
  const client = getConvexHttpClient();
  if (!client) return [];

  try {
    return await client.query(api.watchlists.listWatchlists, { userId });
  } catch {
    return [];
  }
}

async function countMessagesToday(userId: string) {
  const client = getConvexHttpClient();
  if (!client) return 0;

  const start = new Date();
  start.setHours(0, 0, 0, 0);

  try {
    return await client.query(api.assistant.countUserMessagesSince, {
      userId,
      since: start.getTime(),
    });
  } catch {
    return 0;
  }
}

function positionsToCsv(positions: Position[]) {
  if (positions.length === 0) {
    return "symbol,asset_class,qty,avg_entry,current_price,market_value,today_pl,total_pl\nNo open positions";
  }

  return [
    "symbol,asset_class,qty,avg_entry,current_price,market_value,today_pl,total_pl",
    ...positions.map((position) =>
      [
        position.symbol,
        position.assetClass,
        position.qty,
        position.avgEntryPrice,
        position.currentPrice,
        position.marketValue,
        position.todayPl,
        position.totalPl,
      ].join(","),
    ),
  ].join("\n");
}

function ordersToSummary(orders: AlpacaOrder[]) {
  if (orders.length === 0) {
    return "No filled orders in the selected recent history.";
  }

  return orders
    .map((order) => {
      const qty = Number(order.filled_qty || order.qty || 0);
      const price = Number(order.filled_avg_price || order.limit_price || 0);
      const date = order.filled_at ?? order.submitted_at ?? order.created_at;

      return `${order.side.toUpperCase()} ${qty} ${order.symbol} @ ${formatMoney(price)} on ${new Date(date).toLocaleDateString()}`;
    })
    .join("\n");
}

function historySummary(history: Array<{ time: number; value: number }>) {
  if (history.length < 2) {
    return "Not enough portfolio history for trend analysis.";
  }

  const start = history[0];
  const end = history[history.length - 1];
  const change = end.value - start.value;
  const pct = start.value > 0 ? change / start.value : 0;

  return `Start equity ${formatMoney(start.value)}, end equity ${formatMoney(end.value)}, change ${formatSignedMoney(change)} (${formatPercent(pct)}).`;
}

function watchlistsToSummary(watchlists: Awaited<ReturnType<typeof getWatchlists>>) {
  if (!watchlists || watchlists.length === 0) {
    return "No active watchlists.";
  }

  return watchlists
    .map((watchlist) => `${watchlist.name}: ${watchlist.items.map((item) => item.symbol).join(", ") || "empty"}`)
    .join("\n");
}

function formatMoney(value: number) {
  return formatAssetPrice(Number.isFinite(value) ? value : 0, "stocks");
}

function formatSignedMoney(value: number) {
  const sign = value >= 0 ? "+" : "-";
  return `${sign}${formatMoney(Math.abs(value))}`;
}

function formatPercent(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}
