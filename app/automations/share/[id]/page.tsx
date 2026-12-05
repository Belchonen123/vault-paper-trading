import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConvexHttpClient } from "convex/browser";

import { SharedAutomation } from "@/components/automations/public-automations";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shared Automation",
  description: "View a public Vault automation rule.",
};

export default async function SharedAutomationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const automation = await getAutomation(id);
  if (!automation) notFound();
  return <SharedAutomation automation={automation} />;
}

async function getAutomation(id: string) {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) return null;

  try {
    const client = new ConvexHttpClient(url);
    return await client.query(api.automations.getPublicAutomation, { id: id as Id<"automations"> });
  } catch {
    return null;
  }
}
