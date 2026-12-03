import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";
import { logServerError } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** Sends one synthetic error to the error tracker. Admins only, so visitors cannot flood it. */
export async function GET() {
  if (!(await isAdminRequest())) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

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
