import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";
import { logServerError, logInfo } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST() {
  if (!(await isAdminRequest())) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  try {
    const apiKey = process.env.RESEND_API_KEY;
    const to = process.env.OPERATOR_ALERT_EMAIL ?? process.env.NOTIFICATION_TEST_EMAIL;
    if (!apiKey || !to) {
      return NextResponse.json({ ok: false, message: "Resend or recipient env vars are missing." }, { status: 400 });
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.NOTIFICATION_FROM_EMAIL ?? "Vault <onboarding@resend.dev>",
        to,
        subject: "Vault admin test email",
        html: "<p>Your Vault production email path is working.</p>",
      }),
    });

    logInfo("admin_test_email", { route: "/api/admin/test-email", action: "send", status_code: response.status });
    return NextResponse.json({ ok: response.ok }, { status: response.ok ? 200 : 502 });
  } catch (error) {
    logServerError(error, { route: "/api/admin/test-email", action: "send" });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
