import type { Metadata } from "next";
import { ConvexHttpClient } from "convex/browser";

import { ExploreAutomations } from "@/components/automations/public-automations";
import { api } from "@/convex/_generated/api";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore Automations | Vault",
  description: "Browse public Vault trading automations.",
};

export default async function ExploreAutomationsPage() {
  const automations = await getPublicAutomations();
  return <ExploreAutomations automations={automations} />;
}

async function getPublicAutomations() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) return [];

  try {
    const client = new ConvexHttpClient(url);
    return await client.query(api.automations.listPublicAutomations, {});
  } catch {
    return [];
  }
}
