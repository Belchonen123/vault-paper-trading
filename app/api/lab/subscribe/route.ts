import { ConvexHttpClient } from "convex/browser";
import { NextResponse } from "next/server";

import { api } from "@/convex/_generated/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!email.includes("@")) return NextResponse.redirect(new URL("/lab?subscribed=invalid", request.url));
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (url) {
    try {
      const client = new ConvexHttpClient(url);
      await client.mutation(api.bots.subscribe, { email });
    } catch {
      return NextResponse.redirect(new URL("/lab?subscribed=queued", request.url));
    }
  }
  return NextResponse.redirect(new URL("/lab?subscribed=true", request.url));
}
