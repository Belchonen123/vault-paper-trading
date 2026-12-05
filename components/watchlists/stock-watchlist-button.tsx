"use client";

import { useMemo, useState } from "react";
import { Check, Plus, Star } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { track } from "@/lib/observability/track";

import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { cn } from "@/lib/utils";

const DEMO_USER_ID = "demo-user";

type WatchlistWithItems = Doc<"watchlists"> & {
  items: Doc<"watchlistItems">[];
};

export function StockWatchlistButton({ symbol }: { symbol: string }) {
  const userId = DEMO_USER_ID;
  const watchlists = useQuery(api.watchlists.listWatchlists, { userId });
  const createWatchlist = useMutation(api.watchlists.createWatchlist);
  const addToWatchlist = useMutation(api.watchlists.addToWatchlist);
  const removeFromWatchlist = useMutation(api.watchlists.removeFromWatchlist);
  const [isOpen, setIsOpen] = useState(false);

  const typedWatchlists = useMemo(
    () => (watchlists ?? []) as WatchlistWithItems[],
    [watchlists],
  );
  const memberships = useMemo(() => {
    return new Map(
      typedWatchlists.flatMap((watchlist) =>
        watchlist.items
          .filter((item) => item.symbol === symbol)
          .map((item) => [watchlist._id, item._id] as const),
      ),
    );
  }, [symbol, typedWatchlists]);
  const isStarred = memberships.size > 0;

  async function toggleWatchlist(watchlistId: Id<"watchlists">) {
    const existingItemId = memberships.get(watchlistId);

    if (existingItemId) {
      await removeFromWatchlist({ itemId: existingItemId });
      return;
    }

    await addToWatchlist({ watchlistId, symbol });
    track("watchlist_add", { symbol });
  }

  return (
    <div className="relative">
      <Button
        type="button"
        variant={isStarred ? "default" : "outline"}
        className={cn(isStarred ? "bg-primary text-primary-foreground" : "bg-background")}
        onClick={() => setIsOpen((current) => !current)}
      >
        <Star className={cn("h-4 w-4", isStarred ? "fill-current" : "")} />
        Watchlist
      </Button>

      {isOpen ? (
        <div className="absolute right-0 top-12 z-20 w-72 rounded-lg border border-border bg-card p-2 shadow-2xl">
          {!watchlists ? (
            <div className="space-y-2 p-2">
              <div className="h-9 animate-pulse rounded-md bg-white/10" />
              <div className="h-9 animate-pulse rounded-md bg-white/10" />
            </div>
          ) : typedWatchlists.length === 0 ? (
            <button
              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-primary transition hover:bg-primary/10"
              type="button"
              onClick={async () => {
                const id = await createWatchlist({ name: "My Watchlist", userId });
                await addToWatchlist({ watchlistId: id, symbol });
                track("watchlist_add", { symbol });
              }}
            >
              <Plus className="h-4 w-4" />
              Create My Watchlist
            </button>
          ) : (
            <div className="max-h-72 overflow-y-auto">
              {typedWatchlists.map((watchlist) => {
                const checked = memberships.has(watchlist._id);

                return (
                  <label
                    key={watchlist._id}
                    className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-white transition hover:bg-white/[0.05]"
                  >
                    <span
                      className={cn(
                        "flex h-5 w-5 items-center justify-center rounded border border-border",
                        checked ? "border-primary bg-primary text-primary-foreground" : "",
                      )}
                    >
                      {checked ? <Check className="h-3.5 w-3.5" /> : null}
                    </span>
                    <input
                      className="sr-only"
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        void toggleWatchlist(watchlist._id);
                      }}
                    />
                    {watchlist.name}
                  </label>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
