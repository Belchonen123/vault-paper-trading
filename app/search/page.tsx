"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search, SearchX } from "lucide-react";

import { AssetToggle } from "@/components/asset-toggle";
import { PageTransition } from "@/components/navigation/page-transition";
import { fallbackCryptoAssets, parseAssetClass, stockSearchAssets } from "@/lib/assets";

function SearchClient() {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const assetClass = parseAssetClass(searchParams?.get("asset") ?? "all");
  const results = useMemo(() => {
    const normalized = query.trim().toUpperCase();
    const assets = [...stockSearchAssets, ...fallbackCryptoAssets]
      .filter((asset) => assetClass === "all" || asset.assetClass === assetClass);

    if (!normalized) {
      return assets;
    }

    return assets.filter((asset) =>
      asset.symbol.includes(normalized) || asset.name.toUpperCase().includes(normalized),
    );
  }, [assetClass, query]);

  return (
    <PageTransition>
      <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
        <section className="mx-auto flex min-h-[calc(100svh-8rem)] w-full max-w-3xl flex-col">
          <div className="sticky top-0 z-10 bg-background pb-4">
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-3xl font-semibold text-white">Search</h1>
              <AssetToggle includeAll />
            </div>
            <label className="mt-5 flex h-12 items-center gap-3 rounded-lg border border-border bg-card px-4">
              <Search className="h-5 w-5 text-muted-foreground" />
              <input
                className="h-full min-w-0 flex-1 bg-transparent text-lg text-white outline-none placeholder:text-muted-foreground"
                placeholder="Search by symbol or company"
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          </div>

          {results.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <SearchX className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-xl font-semibold text-white">No symbols match {query}</h2>
              <p className="mt-2 max-w-sm text-muted-foreground">
                Try another ticker or company name.
              </p>
            </div>
          ) : (
            <div className="mt-5">
              <p className="text-sm font-medium uppercase tracking-[0.22em] text-muted-foreground">
                {query ? "Matches" : "Popular"}
              </p>
              <div className="mt-3 grid gap-3">
                {results.map((asset) => (
                  <Link
                    key={asset.symbol}
                    href={`/stocks/${asset.routeSymbol}`}
                    className="flex min-h-14 items-center justify-between rounded-lg border border-border bg-card px-4 transition active:scale-[0.97]"
                  >
                    <span>
                      <span className="font-semibold text-white">{asset.symbol}</span>
                      <span className="ml-3 text-sm text-muted-foreground">{asset.name}</span>
                    </span>
                    <span className="rounded border border-border px-2 py-1 text-xs text-muted-foreground">
                      {asset.assetClass === "crypto" ? "Crypto" : "Stock"}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </PageTransition>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchClient />
    </Suspense>
  );
}
