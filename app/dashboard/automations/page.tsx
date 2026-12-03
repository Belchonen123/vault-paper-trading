import type { Metadata } from "next";

import { AutomationBuilderClient } from "@/components/automations/automation-builder-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Automations | Vault",
  description: "Build visual IF-THEN trading automations.",
  robots: { index: false, follow: false },
};

export default function AutomationsPage() {
  return <AutomationBuilderClient />;
}
