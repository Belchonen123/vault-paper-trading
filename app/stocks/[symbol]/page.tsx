import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { PageTransition } from "@/components/navigation/page-transition";
import { StockDetailClient } from "@/components/stocks/stock-detail-client";
import { StockTabs } from "@/components/stocks/stock-tabs";
import { fromRouteSymbol, getFriendlyAssetName, isCryptoSymbol, toRouteSymbol } from "@/lib/assets";
import { getStockDetailData } from "@/lib/stock-data";
import { cn } from "@/lib/utils";

type StockPageProps = {
  params: Promise<{
    symbol: string;
  }>;
};

export async function generateMetadata({ params }: StockPageProps): Promise<Metadata> {
  const symbol = fromRouteSymbol((await params).symbol);
  const name = getFriendlyAssetName(symbol);
  const routeSymbol = toRouteSymbol(symbol);

  return {
    title: symbol,
    description: `Track ${name}, live paper trading prices, and watchlist status in Vault.`,
    openGraph: {
      title: `${symbol} | Vault`,
      description: `Live paper trading detail for ${symbol}.`,
      images: [{ url: `/stocks/${routeSymbol}/opengraph-image`, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${symbol} | Vault`,
      description: `Live paper trading detail for ${symbol}.`,
      images: [`/stocks/${routeSymbol}/opengraph-image`],
    },
  };
}

export default async function StockPage({ params }: StockPageProps) {
  const symbol = fromRouteSymbol((await params).symbol);
  const data = await getStockDetailData(symbol);
  const backHref = isCryptoSymbol(symbol) ? "/dashboard?asset=crypto" : "/dashboard?asset=stocks";

  return (
    <PageTransition>
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-5xl">
        <Link
          href={backHref}
          className={cn(buttonVariants({ variant: "ghost" }), "mb-8 text-muted-foreground")}
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>
        <StockTabs symbol={toRouteSymbol(symbol)} active="overview" />
        <StockDetailClient symbol={symbol} initialData={data} />
      </div>
    </main>
    </PageTransition>
  );
}
