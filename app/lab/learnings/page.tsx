import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "What We Learned | Bot Lab",
};

export default function LearningsPage() {
  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-white" href="/lab">
          <ArrowLeft className="h-4 w-4" />
          Bot Lab
        </Link>
        <h1 className="mt-6 text-4xl font-semibold text-white">What we learned</h1>
        <p className="mt-3 text-muted-foreground">Bot Lab is meant to be honest about both wins and failures. These notes should become more useful as sample size grows.</p>
        <div className="mt-6 grid gap-4">
          {[
            ["Sample size beats vibes", "A bot leading after two weeks is interesting, not conclusive. Significance labels keep early winners from looking smarter than they are."],
            ["Backtests are a hypothesis", "The live-vs-backtest comparison is there to expose regime shifts and broken assumptions, not to sell a curve-fit story."],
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
