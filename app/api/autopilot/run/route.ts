import { NextResponse } from "next/server";

import { isOperator, isScheduler, runAutopilot } from "@/lib/autopilot/runner";
import { logServerError } from "@/lib/logger";
import { checkRateLimit, clientAddress } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Runs today's step. Called by the Convex weekday cron (with the server
 * secret header) or by the operator's "Run now" button (with the code).
 */
export async function POST(request: Request) {
  const fromScheduler = isScheduler(request.headers.get("x-autopilot-secret"));

  if (!fromScheduler) {
    const limit = checkRateLimit(`autopilot-run:${clientAddress(request)}`, 5, 60_000);
    if (!limit.allowed) {
      return NextResponse.json({ message: "Too many attempts. Wait a minute." }, { status: 429 });
    }

    const body = (await request.json().catch(() => ({}))) as { code?: unknown };
    if (!isOperator(body.code)) {
      return NextResponse.json({ message: "That operator code is not right." }, { status: 403 });
    }
  }

  try {
    return NextResponse.json(await runAutopilot());
  } catch (error) {
    logServerError(error, { route: "/api/autopilot/run", action: "run" });
    return NextResponse.json({ message: "The autopilot run failed. Nothing further was traded." }, { status: 500 });
  }
}
