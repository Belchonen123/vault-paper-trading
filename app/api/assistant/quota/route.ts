import { NextResponse } from "next/server";

import { buildAssistantContext } from "@/lib/assistant-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const context = await buildAssistantContext();

  return NextResponse.json(context.quota);
}
