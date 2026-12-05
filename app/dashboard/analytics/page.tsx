import type { Metadata } from "next";

import { AnalyticsClient } from "@/components/analytics/analytics-client";
import { getAnalyticsData, type AnalyticsRange } from "@/lib/analytics";

type AnalyticsPageProps = {
  searchParams?: Promise<{
    range?: string;
    start?: string;
    end?: string;
  }>;
};

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Analytics",
  description: "Risk, return, trade, and concentration analytics for your paper trading account.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AnalyticsPage({ searchParams }: AnalyticsPageProps) {
  const query = await searchParams;
  const range = parseAnalyticsRange(query?.range);
  const data = await getAnalyticsData(range, query?.start, query?.end);

  return <AnalyticsClient data={data} />;
}

function parseAnalyticsRange(value?: string): AnalyticsRange {
  const ranges: AnalyticsRange[] = ["1W", "1M", "3M", "YTD", "1Y", "ALL", "Custom"];
  return ranges.find((range) => range === value) ?? "1M";
}
