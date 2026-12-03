import { NextResponse } from "next/server";

import { logInfo, logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { email?: string };
    const email = body.email?.trim();
    if (!email || !email.includes("@")) {
      return NextResponse.json({ ok: false, message: "Valid email required." }, { status: 400 });
    }

    const apiKey = process.env.RESEND_API_KEY;
    const audienceId = process.env.RESEND_AUDIENCE_ID;
    if (apiKey && audienceId) {
      const response = await fetch(`https://api.resend.com/audiences/${audienceId}/contacts`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, unsubscribed: false }),
      });

      if (!response.ok && response.status !== 409) {
        return NextResponse.json({ ok: false }, { status: 502 });
      }
    }

    logInfo("status_subscribe", { route: "/api/status/subscribe", action: "subscribe", status_code: 200 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError(error, { route: "/api/status/subscribe", action: "subscribe" });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
