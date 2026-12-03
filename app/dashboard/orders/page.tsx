import type { Metadata } from "next";

import { OrdersClient } from "@/components/orders/orders-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Orders | Vault",
  description: "Order history and open order management for Vault.",
  robots: {
    index: false,
    follow: false,
  },
};

type OrderTab = "all" | "open" | "filled" | "canceled";

export default function OrdersPage({
  searchParams,
}: {
  searchParams?: { tab?: string };
}) {
  return <OrdersClient initialTab={parseTab(searchParams?.tab)} />;
}

function parseTab(value?: string): OrderTab {
  return value === "open" || value === "filled" || value === "canceled" ? value : "all";
}
