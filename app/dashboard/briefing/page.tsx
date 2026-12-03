import type { Metadata } from "next";

import { BriefingClient } from "@/components/briefings/briefing-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Daily AI Briefing | Vault",
  description: "Personalized morning market digest based on your positions and watchlists.",
};

export default function BriefingPage() {
  return <BriefingClient />;
}
