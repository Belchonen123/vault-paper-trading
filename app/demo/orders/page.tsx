import { DemoOrdersClient } from "@/components/demo/demo-orders-client";
import { getDemoData } from "@/lib/demo/generator";

export default function DemoOrdersPage() {
  return <DemoOrdersClient initialOrders={getDemoData().orders} />;
}
