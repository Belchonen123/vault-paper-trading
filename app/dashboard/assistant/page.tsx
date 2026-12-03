import type { Metadata } from "next";

import { PortfolioAssistantClient } from "@/components/assistant/portfolio-assistant-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portfolio Assistant | Vault",
  description: "Ask Claude grounded questions about your paper trading portfolio.",
};

export default function AssistantPage() {
  return <PortfolioAssistantClient />;
}
