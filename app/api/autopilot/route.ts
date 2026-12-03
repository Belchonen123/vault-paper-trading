import { NextResponse } from "next/server";

import { getAutopilotView } from "@/lib/autopilot/runner";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** Public: the experiment's settings, leaderboard and recent trades. */
export async function GET() {
  try {
    return NextResponse.json(await getAutopilotView());
  } catch (error) {
    logServerError(error, { route: "/api/autopilot", action: "GET" });
    return NextResponse.json({ message: "Autopilot results could not be loaded." }, { status: 500 });
  }
}
