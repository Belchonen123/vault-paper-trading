import { ConvexHttpClient } from "convex/browser";
import { NextResponse } from "next/server";

import { api } from "@/convex/_generated/api";
import { sendNotificationEmail } from "@/lib/email/send";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

const userId = "demo-user";

export async function POST() {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) {
    return NextResponse.json({ message: "Convex is not configured." }, { status: 503 });
  }

  try {
    const client = new ConvexHttpClient(convexUrl);
    const preferences = await client.query(api.notifications.getPreferences, { userId });
    const emailAddress = preferences.emailAddress || process.env.NOTIFICATION_TEST_EMAIL;

    if (!emailAddress) {
      return NextResponse.json({ message: "Add an email address before sending a test." }, { status: 400 });
    }

    await client.mutation(api.notifications.createTestNotification, { userId });
    const result = await sendNotificationEmail({
      to: emailAddress,
      type: "milestone",
      title: "Vault notifications test",
      body: "Your in-app and email notifications are connected.",
    });

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    logServerError(error, { route: "/api/notifications/test-email", action: "send" });
    return NextResponse.json({ message: "Test email could not be sent." }, { status: 500 });
  }
}
