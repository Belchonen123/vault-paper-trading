import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";

import { api } from "@/convex/_generated/api";
import { isAdminRequest } from "@/lib/admin";
import { logServerError, logInfo } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isAdminRequest())) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { title?: string; body?: string; link?: string };
    if (!body.title || !body.body) {
      return NextResponse.json({ ok: false, message: "Title and body are required." }, { status: 400 });
    }

    const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
    if (!convexUrl) {
      return NextResponse.json({ ok: false, message: "Convex URL is missing." }, { status: 400 });
    }

    const client = new ConvexHttpClient(convexUrl);
    const result = await client.mutation(api.admin.broadcastNotification, {
      title: body.title,
      body: body.body,
      link: body.link,
    });
    logInfo("admin_broadcast", { route: "/api/admin/broadcast", action: "send", status_code: 200, sent: result.sent });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logServerError(error, { route: "/api/admin/broadcast", action: "send" });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
