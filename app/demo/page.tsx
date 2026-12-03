import Link from "next/link";
import { Suspense } from "react";

import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { getDemoData } from "@/lib/demo/generator";

export const dynamic = "force-dynamic";

export default function DemoPage() {
  const data = getDemoData("1M");

  return (
    <>
      <DemoBanner />
      <Suspense fallback={null}>
        <DashboardClient initialSnapshot={data.dashboard} demoMode demoWatchlists={data.watchlists} demoOrdersLink="/demo/orders" />
      </Suspense>
    </>
  );
}

function DemoBanner() {
  return (
    <section className="border-b border-primary/20 bg-primary/10 px-4 py-4 text-foreground sm:px-6 lg:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-sm text-white">
          You&apos;re viewing a demo with simulated positions, orders, watchlists, alerts, and analytics. Prices are illustrative for the walkthrough.
        </p>
        <Link className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground" href="/sign-up">
          Sign up to use your own account
        </Link>
      </div>
    </section>
  );
}
