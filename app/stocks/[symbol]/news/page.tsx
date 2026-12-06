import type { Metadata } from "next";

import { PageTransition } from "@/components/navigation/page-transition";
import { StockNewsList } from "@/components/stocks/stock-news-list";
import { StockTabs } from "@/components/stocks/stock-tabs";
import { fromRouteSymbol, toRouteSymbol } from "@/lib/assets";
import { getCompanyNews } from "@/lib/finnhub";

type NewsPageProps = {
  params: Promise<{
    symbol: string;
  }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: NewsPageProps): Promise<Metadata> {
  const symbol = fromRouteSymbol((await params).symbol);

  return {
    title: `${symbol} News`,
    description: `Latest market news for ${symbol}.`,
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function StockNewsPage({ params }: NewsPageProps) {
  const symbol = fromRouteSymbol((await params).symbol);
  const articles = await getCompanyNews(symbol, dateDaysAgo(60), dateDaysAgo(0));

  return (
    <PageTransition>
      <main className="min-h-screen bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
        <div className="mx-auto max-w-4xl">
          <StockTabs symbol={toRouteSymbol(symbol)} active="news" />
          <StockNewsList symbol={toRouteSymbol(symbol)} articles={articles} />
        </div>
      </main>
    </PageTransition>
  );
}

function dateDaysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}
