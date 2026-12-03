import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { DemoStockClient } from "@/components/demo/demo-stock-client";
import { buttonVariants } from "@/components/ui/button";
import { getDemoStock } from "@/lib/demo/generator";
import { cn } from "@/lib/utils";

export default function DemoStockPage({ params }: { params: { symbol: string } }) {
  const stock = getDemoStock(params.symbol);

  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-5xl">
        <Link href="/demo" className={cn(buttonVariants({ variant: "ghost" }), "mb-8 text-muted-foreground")}>
          <ArrowLeft className="h-4 w-4" />
          Demo dashboard
        </Link>
        <DemoStockClient stock={stock} />
      </div>
    </main>
  );
}
