import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

import { OptionsChainClient } from "@/components/stocks/options-chain-client";
import { StockTabs } from "@/components/stocks/stock-tabs";
import { buttonVariants } from "@/components/ui/button";
import { PageTransition } from "@/components/navigation/page-transition";
import { fromRouteSymbol, isCryptoSymbol, toRouteSymbol } from "@/lib/assets";
import { getOptionsChainData } from "@/lib/options-data";
import { cn } from "@/lib/utils";

type OptionsPageProps = {
  params: Promise<{
    symbol: string;
  }>;
  searchParams?: Promise<{
    expiration?: string;
    strikes?: string;
  }>;
};

export async function generateMetadata({ params }: OptionsPageProps): Promise<Metadata> {
  const symbol = fromRouteSymbol((await params).symbol);

  return {
    title: `${symbol} Options`,
    description: `Explore ${symbol} option chains, greeks, and paper trading order tickets in Vault.`,
  };
}

export default async function OptionsPage({ params, searchParams }: OptionsPageProps) {
  const symbol = fromRouteSymbol((await params).symbol);
  const routeSymbol = toRouteSymbol(symbol);
  const backHref = isCryptoSymbol(symbol) ? "/dashboard?asset=crypto" : "/dashboard?asset=stocks";
  const query = await searchParams;
  const data = await getOptionsChainData(symbol, query?.expiration, query?.strikes !== "all");

  return (
    <PageTransition>
      <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <Link
            href={backHref}
            className={cn(buttonVariants({ variant: "ghost" }), "mb-6 text-muted-foreground")}
          >
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Link>
          <StockTabs symbol={routeSymbol} active="options" />
          <OptionsChainClient initialData={data} />
        </div>
      </main>
    </PageTransition>
  );
}
