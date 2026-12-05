import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { SimulationNotice } from "@/components/bots/simulation-notice";
import { getBotLabData } from "@/lib/bots/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Daily Notes | Bot Lab",
  description: "Daily journal of the simulated Bot Lab. Generated data, not market results.",
};

export default async function DailyPage() {
  const data = await getBotLabData();
  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-white" href="/lab">
          <ArrowLeft className="h-4 w-4" />
          Bot Lab
        </Link>
        <h1 className="mt-6 text-4xl font-semibold text-white">Daily journal</h1>
        <SimulationNotice className="mt-6" />
        <div className="mt-6 space-y-4">
          {data.posts.map((post) => (
            <article key={post.date} className="rounded-lg border border-border bg-card p-5">
              <p className="text-sm text-primary">{post.date}</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">{post.title}</h2>
              <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-6 text-muted-foreground">{post.content}</pre>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
