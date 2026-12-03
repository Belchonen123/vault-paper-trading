import type { Metadata } from "next";

import { AutopilotClient } from "@/components/autopilot/autopilot-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Autopilot",
  description: "Trading methods tested side by side on autopilot with paper money.",
};

export default function AutopilotPage() {
  return <AutopilotClient />;
}
