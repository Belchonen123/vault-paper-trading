import { Suspense } from "react";
import type { Metadata } from "next";

import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { parseAssetClass } from "@/lib/assets";
import { getDashboardSnapshot, parseDashboardSimulation } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Portfolio dashboard for Vault.",
  robots: {
    index: false,
    follow: false,
  },
};

async function DashboardData({
  asset,
  simulate,
}: {
  asset?: string;
  simulate?: string;
}) {
  const snapshot = await getDashboardSnapshot(
    "1D",
    parseDashboardSimulation(simulate ?? null),
    parseAssetClass(asset),
  );

  return <DashboardClient initialSnapshot={snapshot} />;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ simulate?: string; asset?: string }>;
}) {
  const query = await searchParams;
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardData asset={query?.asset} simulate={query?.simulate} />
    </Suspense>
  );
}
