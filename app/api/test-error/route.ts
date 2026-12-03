import { NextResponse } from "next/server";

import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    throw new Error("Vault synthetic Sentry verification error");
  } catch (error) {
    logServerError(error, {
      route: "/api/test-error",
      action: "sentry_verification",
      status_code: 500,
    });

    return NextResponse.json(
      {
        ok: false,
        message: "Synthetic error captured. Check Sentry for Vault synthetic Sentry verification error.",
      },
      { status: 500 },
    );
  }
}
