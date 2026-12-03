import { AnalyticsClient } from "@/components/analytics/analytics-client";
import { getDemoData } from "@/lib/demo/generator";

export default function DemoAnalyticsPage() {
  return <AnalyticsClient data={getDemoData().analytics} />;
}
