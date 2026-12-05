import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { SimulationNotice } from "@/components/bots/simulation-notice";

export const metadata: Metadata = {
  title: "How to Read the Lab | Bot Lab",
  description: "The rules the Bot Lab leaderboard is designed around. The lab itself runs on generated data.",
};

export default function LearningsPage() {
  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-white" href="/lab">
          <ArrowLeft className="h-4 w-4" />
          Bot Lab
        </Link>
        <h1 className="mt-6 text-4xl font-semibold text-white">How to read the lab</h1>
        <p className="mt-3 text-muted-foreground">The lab runs on generated data, so it has no trading results to report. These are the rules the leaderboard is designed around, and they apply to any strategy comparison.</p>
        <SimulationNotice className="mt-6" />
        <div className="mt-6 grid gap-4">
          {[
            ["Sample size beats vibes", "A bot leading after two weeks is interesting, not conclusive. Significance labels keep early winners from looking smarter than they are."],
            ["Backtests are a hypothesis", "Comparing a backtest with what happens afterwards exposes regime shifts and broken assumptions. A backtest alone is a curve-fit story."],
            ["Cash is a position", "Several strategies intentionally sit in cash when their signal is weak. That can look boring, but it is part of the strategy."],
            ["Losses stay visible", "Failing bots remain on the board because negative evidence is still evidence. Hiding losers would make the lab less credible."],
          ].map(([title, body]) => (
            <section key={title} className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-xl font-semibold text-white">{title}</h2>
              <p className="mt-2 text-muted-foreground">{body}</p>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
