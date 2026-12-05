"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, GripVertical, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMutation, useQuery } from "convex/react";

import { Button } from "@/components/ui/button";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useRealtimePrice } from "@/hooks/use-realtime-price";
import { formatAssetPrice, isCryptoSymbol, toRouteSymbol, type AssetClass } from "@/lib/assets";
import { trackProductEvent } from "@/lib/observability/client-events";
import { cn } from "@/lib/utils";

const DEMO_USER_ID = "demo-user";

type WatchlistWithItems = Doc<"watchlists"> & {
  items: Doc<"watchlistItems">[];
};

const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function NewWatchlistDialog({
  isOpen,
  onClose,
  onCreate,
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("");

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <form
        className="w-full max-w-sm rounded-lg border border-border bg-card p-5 shadow-2xl"
        onSubmit={async (event) => {
          event.preventDefault();
          await onCreate(name);
          setName("");
          onClose();
        }}
      >
        <h3 className="text-lg font-semibold text-white">New Watchlist</h3>
        <input
          autoFocus
          className="mt-4 h-11 w-full rounded-md border border-border bg-background px-3 text-white outline-none ring-ring transition focus:ring-2"
          placeholder="Growth names"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!name.trim()}>
            Create
          </Button>
        </div>
      </form>
    </div>
  );
}

function RenameDialog({
  watchlist,
  onClose,
  onRename,
}: {
  watchlist: WatchlistWithItems | null;
  onClose: () => void;
  onRename: (id: Id<"watchlists">, name: string) => Promise<void>;
}) {
  const [name, setName] = useState("");

  useEffect(() => {
    setName(watchlist?.name ?? "");
  }, [watchlist]);

  if (!watchlist) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <form
        className="w-full max-w-sm rounded-lg border border-border bg-card p-5 shadow-2xl"
        onSubmit={async (event) => {
          event.preventDefault();
          await onRename(watchlist._id, name);
          onClose();
        }}
      >
        <h3 className="text-lg font-semibold text-white">Rename Watchlist</h3>
        <input
          autoFocus
          className="mt-4 h-11 w-full rounded-md border border-border bg-background px-3 text-white outline-none ring-ring transition focus:ring-2"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!name.trim()}>
            Save
          </Button>
        </div>
      </form>
    </div>
  );
}

function WatchlistOption({
  watchlist,
  isActive,
  onSelect,
}: {
  watchlist: WatchlistWithItems;
  isActive: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: watchlist._id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-2",
        isActive ? "bg-primary/15 text-white" : "text-muted-foreground hover:bg-white/[0.05]",
      )}
    >
      <button
        className="touch-none text-muted-foreground"
        type="button"
        aria-label={`Reorder ${watchlist.name}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button className="flex-1 text-left text-sm" type="button" onClick={onSelect}>
        {watchlist.name}
      </button>
    </div>
  );
}

function Sparkline({ values, isPositive }: { values: number[]; isPositive: boolean }) {
  if (values.length < 2) return <span aria-label="Price history unavailable">—</span>;
  const points = values;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = Math.max(max - min, 0.01);
  const d = points
    .map((value, index) => {
      const x = (index / (points.length - 1)) * 100;
      const y = 32 - ((value - min) / range) * 28;

      return `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  return (
    <svg viewBox="0 0 100 36" className="h-9 w-28" role="img" aria-label="Recent price trend">
      <path d={d} fill="none" stroke={isPositive ? "#00C805" : "#FF5000"} strokeWidth="2.2" />
    </svg>
  );
}

function FlashingPrice({ price }: { price: NonNullable<ReturnType<typeof useRealtimePrice>["prices"][string]> }) {
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const [previousPrice, setPreviousPrice] = useState(price.price);

  useEffect(() => {
    if (price.price === previousPrice) {
      return;
    }

    setFlash(price.price > previousPrice ? "up" : "down");
    setPreviousPrice(price.price);
    const timer = window.setTimeout(() => setFlash(null), 200);

    return () => window.clearTimeout(timer);
  }, [previousPrice, price.price]);

  return (
    <span
      className={cn(
        "inline-flex min-h-6 rounded px-1.5 transition-colors duration-200",
        flash === "up" ? "bg-primary/20" : "",
        flash === "down" ? "bg-[#FF5000]/20" : "",
      )}
    >
      <AnimatedNumber
        value={price.price}
        format={(current) => formatAssetPrice(current, price.assetClass)}
      />
    </span>
  );
}

function WatchlistItemRow({
  item,
  onRemove,
}: {
  item: Doc<"watchlistItems">;
  onRemove: (itemId: Id<"watchlistItems">) => Promise<void>;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: item._id,
  });
  const { prices, status } = useRealtimePrice([item.symbol]);
  const price = prices[item.symbol];
  const dayChange = price?.dayChangePercent ?? null;
  const crypto = isCryptoSymbol(item.symbol);
  let longPressTimer: number | null = null;

  function removeWithConfirm() {
    if (window.confirm(`Remove ${item.symbol} from this watchlist?`)) {
      void onRemove(item._id);
    }
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="grid grid-cols-[34px_1fr_120px_110px_130px] items-center gap-3 border-b border-border px-4 py-3 text-sm transition hover:bg-white/[0.04] max-lg:grid-cols-[34px_1fr_100px_95px] max-lg:[&_.sparkline-cell]:hidden"
      onContextMenu={(event) => {
        event.preventDefault();
        removeWithConfirm();
      }}
      onPointerDown={() => {
        longPressTimer = window.setTimeout(removeWithConfirm, 700);
      }}
      onPointerUp={() => {
        if (longPressTimer) {
          window.clearTimeout(longPressTimer);
        }
      }}
      onPointerLeave={() => {
        if (longPressTimer) {
          window.clearTimeout(longPressTimer);
        }
      }}
    >
      <button
        className="touch-none text-muted-foreground"
        type="button"
        aria-label={`Reorder ${item.symbol}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <Link className="flex items-center gap-2 font-semibold text-white" href={`/stocks/${toRouteSymbol(item.symbol)}`}>
        {crypto ? <span className="h-2 w-2 animate-pulse rounded-full bg-primary" /> : null}
        {item.symbol}
      </Link>
      <p className="text-right text-white">
        {price ? (
          <FlashingPrice price={price} />
        ) : "Loading"}
        {price ? (
          <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">
            {price.label === "Simulated" ? "Simulated" : status === "delayed" ? "Delayed" : status === "rate_limited" ? "Throttled" : price.label}
          </span>
        ) : null}
      </p>
      <p className={cn("text-right", (dayChange ?? 0) >= 0 ? "text-[#00C805]" : "text-[#FF5000]")}>
        {dayChange === null ? "—" : <AnimatedNumber value={dayChange} format={(value) => percentFormatter.format(value)} />}
      </p>
      <div className="sparkline-cell flex justify-end">
        <Sparkline values={price?.sparkline ?? []} isPositive={(dayChange ?? 0) >= 0} />
      </div>
    </div>
  );
}

export function WatchlistSection({ assetClass = "stocks" }: { assetClass?: AssetClass }) {
  const userId = DEMO_USER_ID;
  const watchlists = useQuery(api.watchlists.listWatchlists, { userId });
  const createWatchlist = useMutation(api.watchlists.createWatchlist);
  const renameWatchlist = useMutation(api.watchlists.renameWatchlist);
  const deleteWatchlist = useMutation(api.watchlists.deleteWatchlist);
  const reorderWatchlists = useMutation(api.watchlists.reorderWatchlists);
  const removeFromWatchlist = useMutation(api.watchlists.removeFromWatchlist);
  const reorderWatchlistItems = useMutation(api.watchlists.reorderWatchlistItems);
  const [activeId, setActiveId] = useState<Id<"watchlists"> | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isNewDialogOpen, setIsNewDialogOpen] = useState(false);
  const [renamingWatchlist, setRenamingWatchlist] = useState<WatchlistWithItems | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const typedWatchlists = useMemo(
    () => (watchlists ?? []) as WatchlistWithItems[],
    [watchlists],
  );
  const activeWatchlist = useMemo(
    () => typedWatchlists.find((watchlist) => watchlist._id === activeId) ?? typedWatchlists[0],
    [activeId, typedWatchlists],
  );
  const activeItems = useMemo(() => {
    const items = activeWatchlist?.items ?? [];

    if (assetClass === "all") {
      return items;
    }

    return items.filter((item) => (assetClass === "crypto" ? isCryptoSymbol(item.symbol) : !isCryptoSymbol(item.symbol)));
  }, [activeWatchlist, assetClass]);

  useEffect(() => {
    if (!activeId && typedWatchlists.length > 0) {
      setActiveId(typedWatchlists[0]._id);
    }
  }, [activeId, typedWatchlists]);

  async function handleWatchlistDragEnd(event: DragEndEvent) {
    if (!event.over || event.active.id === event.over.id) {
      return;
    }

    const oldIndex = typedWatchlists.findIndex((watchlist) => watchlist._id === event.active.id);
    const newIndex = typedWatchlists.findIndex((watchlist) => watchlist._id === event.over?.id);
    const ordered = arrayMove(typedWatchlists, oldIndex, newIndex);
    await reorderWatchlists({ orderedIds: ordered.map((watchlist) => watchlist._id) });
  }

  async function handleItemDragEnd(event: DragEndEvent) {
    if (!activeWatchlist || !event.over || event.active.id === event.over.id) {
      return;
    }

    const oldIndex = activeItems.findIndex((item) => item._id === event.active.id);
    const newIndex = activeItems.findIndex((item) => item._id === event.over?.id);
    const ordered = arrayMove(activeItems, oldIndex, newIndex);

    await reorderWatchlistItems({
      watchlistId: activeWatchlist._id,
      orderedIds: ordered.map((item) => item._id),
    });
  }

  return (
    <section className="rounded-lg border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">Watchlist</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Convex-backed lists synced across sessions.
          </p>
        </div>
        <div className="relative flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-w-48 justify-between bg-background"
            onClick={() => setIsDropdownOpen((current) => !current)}
          >
            {activeWatchlist?.name ?? "Select watchlist"}
            <ChevronDown className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Rename active watchlist"
            disabled={!activeWatchlist}
            onClick={() => setRenamingWatchlist(activeWatchlist ?? null)}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Delete active watchlist"
            disabled={!activeWatchlist}
            onClick={() => {
              if (activeWatchlist && window.confirm(`Delete ${activeWatchlist.name}?`)) {
                void deleteWatchlist({ id: activeWatchlist._id });
                setActiveId(null);
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          {isDropdownOpen ? (
            <div className="absolute right-0 top-12 z-20 w-72 rounded-lg border border-border bg-card p-2 shadow-2xl">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleWatchlistDragEnd}
              >
                <SortableContext
                  items={typedWatchlists.map((watchlist) => watchlist._id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="max-h-72 overflow-y-auto">
                    {typedWatchlists.map((watchlist) => (
                      <WatchlistOption
                        key={watchlist._id}
                        watchlist={watchlist}
                        isActive={watchlist._id === activeWatchlist?._id}
                        onSelect={() => {
                          setActiveId(watchlist._id);
                          setIsDropdownOpen(false);
                        }}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
              <button
                className="mt-2 flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-primary transition hover:bg-primary/10"
                type="button"
                onClick={() => {
                  setIsNewDialogOpen(true);
                  setIsDropdownOpen(false);
                }}
              >
                <Plus className="h-4 w-4" />
                New Watchlist
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {!watchlists ? (
        <div className="space-y-3 p-5">
          <div className="h-12 animate-pulse rounded-md bg-white/10" />
          <div className="h-12 animate-pulse rounded-md bg-white/10" />
          <div className="h-12 animate-pulse rounded-md bg-white/10" />
        </div>
      ) : !activeWatchlist ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Search className="h-5 w-5" />
          </div>
          <h3 className="mt-4 text-lg font-semibold text-white">No watchlists yet</h3>
          <p className="mt-2 text-muted-foreground">Create a list, then star stocks to add them here.</p>
          <Button className="mt-5" type="button" onClick={() => setIsNewDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            New Watchlist
          </Button>
        </div>
      ) : activeItems.length === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-12 text-center">
          <h3 className="text-lg font-semibold text-white">{activeWatchlist.name} is empty</h3>
          <p className="mt-2 text-muted-foreground">Open a {assetClass === "crypto" ? "crypto" : "stock"} page and tap the star to add symbols.</p>
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-[34px_1fr_120px_110px_130px] gap-3 border-b border-border bg-white/[0.03] px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground max-lg:grid-cols-[34px_1fr_100px_95px] max-lg:[&_.sparkline-heading]:hidden">
            <div />
            <div>Symbol</div>
            <div className="text-right">Current Price</div>
            <div className="text-right">Day Change</div>
            <div className="sparkline-heading text-right">1D Sparkline</div>
          </div>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleItemDragEnd}
          >
            <SortableContext
              items={activeItems.map((item) => item._id)}
              strategy={verticalListSortingStrategy}
            >
              {activeItems.map((item) => (
                <WatchlistItemRow
                  key={item._id}
                  item={item}
                  onRemove={async (itemId) => {
                    await removeFromWatchlist({ itemId });
                  }}
                />
              ))}
            </SortableContext>
          </DndContext>
        </div>
      )}

      <NewWatchlistDialog
        isOpen={isNewDialogOpen}
        onClose={() => setIsNewDialogOpen(false)}
        onCreate={async (name) => {
          const id = await createWatchlist({ name, userId });
          trackProductEvent("watchlist_created", { asset_class: assetClass, name_length: name.length });
          setActiveId(id);
        }}
      />
      <RenameDialog
        watchlist={renamingWatchlist}
        onClose={() => setRenamingWatchlist(null)}
        onRename={async (id, name) => {
          await renameWatchlist({ id, name });
        }}
      />
    </section>
  );
}
