import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { SimulationNotice } from "@/components/bots/simulation-notice";
import { BotCompareClient } from "@/components/bots/bot-compare-client";
import { getBotLabData } from "@/lib/bots/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Compare Bots | Bot Lab",
  description: "Overlay the simulated Bot Lab strategies side by side. Generated data, not market results.",
};

export default async function ComparePage() {
  const data = await getBotLabData();
  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-white" href="/lab">
          <ArrowLeft className="h-4 w-4" />
          Bot Lab
        </Link>
        <h1 className="mt-6 text-4xl font-semibold text-white">Compare strategies</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">Overlay bots and compare return, risk, drawdown, and win rate side by side.</p>
        <SimulationNotice className="mt-6" />
        <div className="mt-6">
          <BotCompareClient rows={data.rows} />
        </div>
      </div>
    </main>
  );
}
