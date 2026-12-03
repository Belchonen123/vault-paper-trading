import { NextResponse } from "next/server";

import { FAST_MODEL } from "@/lib/ai/models";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

// The status page and uptime monitors poll this route; a short cache keeps one
// visitor refreshing from turning into four upstream calls each time.
const CACHE_MS = 30_000;
let cached: { at: number; status: number; body: unknown } | null = null;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const simulate = searchParams.get("simulate");

  if (!simulate && cached && Date.now() - cached.at < CACHE_MS) {
    return NextResponse.json(cached.body, { status: cached.status });
  }

  const [alpaca, convex, anthropic, finnhub] = await Promise.all([
    checkAlpaca(simulate),
    checkConvex(),
    checkAnthropic(),
    checkFinnhub(),
  ]);
  const ok = alpaca.ok && convex.ok && anthropic.ok && finnhub.ok;

  const body = {
    ok,
    services: {
      alpaca,
      convex,
      anthropic,
      finnhub,
    },
    checkedAt: new Date().toISOString(),
  };
  const status = ok ? 200 : 503;

  if (!simulate) {
    cached = { at: Date.now(), status, body };
  }

  return NextResponse.json(body, { status });
}

async function checkAnthropic() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return { ok: false, status: "missing_key", message: "Anthropic key is not configured." };
  }

  try {
    // Reads the model's record instead of sending a message: it proves the key
    // works and the model the app uses still exists, and it costs nothing.
    const response = await fetch(`https://api.anthropic.com/v1/models/${encodeURIComponent(FAST_MODEL)}`, {
      headers: {
        "anthropic-version": "2023-06-01",
        "x-api-key": apiKey,
      },
      cache: "no-store",
    });

    return response.ok
      ? { ok: true, status: "ok", message: null }
      : { ok: false, status: response.status === 401 ? "invalid_key" : "down", message: "Anthropic is unavailable." };
  } catch (error) {
    logServerError(error, { route: "/api/health", action: "checkAnthropic" });
    return { ok: false, status: "down", message: "Anthropic is unavailable." };
  }
}

async function checkFinnhub() {
  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) {
    return { ok: false, status: "missing_key", message: "Finnhub key is not configured." };
  }

  try {
    const response = await fetch(`https://finnhub.io/api/v1/quote?symbol=AAPL&token=${apiKey}`, {
      cache: "no-store",
    });

    return response.ok
      ? { ok: true, status: "ok", message: null }
      : { ok: false, status: response.status === 401 ? "invalid_key" : "down", message: "Finnhub is unavailable." };
  } catch (error) {
    logServerError(error, { route: "/api/health", action: "checkFinnhub" });
    return { ok: false, status: "down", message: "Finnhub is unavailable." };
  }
}

async function checkAlpaca(simulate: string | null) {
  if (simulate === "alpaca-down") {
    return { ok: false, status: "down", message: "Alpaca is temporarily unavailable." };
  }

  if (simulate === "invalid-keys") {
    return {
      ok: false,
      status: "invalid_keys",
      message: "Alpaca connection failed. Check your API keys.",
    };
  }

  const key = process.env.APCA_API_KEY_ID;
  const secret = process.env.APCA_API_SECRET_KEY;

  if (!key || !secret) {
    return { ok: false, status: "missing_keys", message: "Alpaca keys are not configured." };
  }

  try {
    const response = await fetch("https://paper-api.alpaca.markets/v2/clock", {
      headers: {
        "APCA-API-KEY-ID": key,
        "APCA-API-SECRET-KEY": secret,
      },
      cache: "no-store",
    });

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        status: "invalid_keys",
        message: "Alpaca connection failed. Check your API keys.",
      };
    }

    if (response.status === 429) {
      return {
        ok: false,
        status: "rate_limited",
        message: "Slowing down to respect API limits.",
      };
    }

    return response.ok
      ? { ok: true, status: "ok", message: null }
      : { ok: false, status: "down", message: "Alpaca is temporarily unavailable." };
  } catch (error) {
    logServerError(error, { route: "/api/health", action: "checkAlpaca" });
    return { ok: false, status: "down", message: "Alpaca is temporarily unavailable." };
  }
}

async function checkConvex() {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

  if (!convexUrl) {
    return { ok: false, status: "missing_url", message: "Convex URL is not configured." };
  }

  try {
    const response = await fetch(`${convexUrl}/version`, { cache: "no-store" });

    return response.ok
      ? { ok: true, status: "ok", message: null }
      : { ok: false, status: "down", message: "Convex is temporarily unavailable." };
  } catch (error) {
    logServerError(error, { route: "/api/health", action: "checkConvex" });
    return { ok: false, status: "down", message: "Convex is temporarily unavailable." };
  }
}
