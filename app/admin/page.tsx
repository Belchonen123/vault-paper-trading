import type { Metadata } from "next";
import { ConvexHttpClient } from "convex/browser";

import { AdminDashboardClient } from "@/components/admin/admin-dashboard-client";
import { api } from "@/convex/_generated/api";
import { requireAdminUser } from "@/lib/admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin | Vault",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  await requireAdminUser();
  const stats = await getStats();

  return <AdminDashboardClient stats={stats} />;
}

async function getStats() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) {
    return fallbackStats();
  }

  try {
    const client = new ConvexHttpClient(url);
    return await client.query(api.admin.getAdminStats, {});
  } catch {
    return fallbackStats();
  }
}

function fallbackStats() {
  const now = Date.now();
  return {
    users: { today: 0, week: 0, allTime: 0 },
    dau: ["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"].map((label) => ({ label, users: 0 })),
    ordersPlaced: 0,
    notionalTraded: 0,
    assistantMessagesToday: 0,
    activePriceAlerts: 0,
    recentSignups: [],
    topUsers: [],
    recentErrors: [],
    costs: [{ date: new Date(now).toISOString().slice(0, 10), totalUsd: 0, anthropicUsd: 0, convexUsd: 0, resendUsd: 0, vercelUsd: 0 }],
    monitor: [],
  };
}
