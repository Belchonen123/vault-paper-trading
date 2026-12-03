"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Newspaper } from "lucide-react";

import type { FinnhubNewsArticle } from "@/lib/finnhub";
import { Button } from "@/components/ui/button";

export function StockNewsList({
  symbol,
  articles,
}: {
  symbol: string;
  articles: FinnhubNewsArticle[];
}) {
  const [visibleCount, setVisibleCount] = useState(10);
  const visibleArticles = useMemo(() => articles.slice(0, visibleCount), [articles, visibleCount]);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">News</p>
          <h1 className="mt-1 text-3xl font-semibold text-white">{symbol}</h1>
        </div>
        <Link className="text-sm font-medium text-primary" href={`/stocks/${symbol}`}>
          Back to detail
        </Link>
      </header>

      <section className="rounded-lg border border-border bg-card">
        {visibleArticles.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Newspaper className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-white">No recent news</h2>
            <p className="mt-2 max-w-md text-muted-foreground">
              Finnhub did not return any recent articles for {symbol}.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {visibleArticles.map((article) => (
              <a
                key={article.id}
                className="grid grid-cols-[64px_1fr] gap-4 p-4 transition hover:bg-white/[0.03] sm:grid-cols-[96px_1fr]"
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {article.image ? (
                  <div
                    aria-hidden="true"
                    className="h-16 w-16 rounded-md bg-cover bg-center sm:h-24 sm:w-24"
                    style={{ backgroundImage: `url("${article.image}")` }}
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-md bg-primary/10 text-primary sm:h-24 sm:w-24">
                    <Newspaper className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="font-semibold text-white sm:text-lg">{article.headline}</h2>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {article.source || "Finnhub"} {"\u00b7"} {formatRelativeTime(article.datetime)}
                  </p>
                  {article.summary ? (
                    <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{article.summary}</p>
                  ) : null}
                </div>
              </a>
            ))}
          </div>
        )}

        {visibleCount < articles.length ? (
          <div className="border-t border-border p-4">
            <Button
              className="w-full"
              type="button"
              variant="outline"
              onClick={() => setVisibleCount((current) => current + 10)}
            >
              Load more news
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function formatRelativeTime(unixSeconds: number) {
  const date = new Date(unixSeconds * 1000);
  const diffMs = Date.now() - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) return "Just now";
  if (diffMs < hour) return `${Math.floor(diffMs / minute)}m ago`;
  if (diffMs < day) return `${Math.floor(diffMs / hour)}h ago`;
  if (diffMs < 2 * day) return "Yesterday";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  }).format(date);
}
