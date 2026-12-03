import type { Metadata } from "next";

import { StatusPageClient } from "@/components/status/status-page-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Status | Vault",
  description: "Vault system status and provider health.",
};

export default async function StatusPage() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const initialHealth = await fetch(`${baseUrl}/api/health`, { cache: "no-store" })
    .then((response) => response.json())
    .catch(() => null);

  return <StatusPageClient initialHealth={initialHealth} />;
}
