import { NextResponse } from "next/server";

import { isOperator, saveAutopilotSettings } from "@/lib/autopilot/runner";
import { logServerError } from "@/lib/logger";
import { checkRateLimit, clientAddress } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

type SettingsBody = {
  code?: unknown;
  enabled?: unknown;
  mode?: unknown;
  maxOrderNotional?: unknown;
  methodToggles?: unknown;
  reset?: unknown;
};

/** Operator only: turns autopilot on or off, picks the mode and methods, or resets the experiment. */
export async function POST(request: Request) {
  const limit = checkRateLimit(`autopilot-settings:${clientAddress(request)}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ message: "Too many attempts. Wait a minute." }, { status: 429 });
  }

  const body = (await request.json().catch(() => ({}))) as SettingsBody;
  if (!process.env.AUTOPILOT_OPERATOR_CODE) {
    return NextResponse.json({ message: "Settings are locked: AUTOPILOT_OPERATOR_CODE is not set on the server." }, { status: 503 });
  }
  if (!isOperator(body.code)) {
    return NextResponse.json({ message: "That operator code is not right." }, { status: 403 });
  }

  const maxOrderNotional = Number(body.maxOrderNotional ?? 2500);
  if (!Number.isFinite(maxOrderNotional) || maxOrderNotional < 10 || maxOrderNotional > 10_000) {
    return NextResponse.json({ message: "Largest order must be between $10 and $10,000." }, { status: 400 });
  }

  const methodToggles: Record<string, boolean> = {};
  if (body.methodToggles && typeof body.methodToggles === "object") {
    for (const [key, value] of Object.entries(body.methodToggles as Record<string, unknown>)) {
      if (/^[a-z0-9-]{1,40}$/.test(key) && typeof value === "boolean") methodToggles[key] = value;
    }
  }

  try {
    await saveAutopilotSettings({
      enabled: body.enabled === true,
      mode: body.mode === "paper" ? "paper" : "simulate",
      maxOrderNotional,
      methodToggles,
      reset: body.reset === true,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError(error, { route: "/api/autopilot/settings", action: "save" });
    return NextResponse.json({ message: "Settings could not be saved." }, { status: 500 });
  }
}
