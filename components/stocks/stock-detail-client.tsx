"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronDown, ExternalLink, Info, Newspaper } from "lucide-react";
import { track } from "@vercel/analytics";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { showToast } from "@/components/ui/toast-provider";
import { StockPriceChart } from "@/components/stocks/stock-price-chart";
import { StockAlertButton } from "@/components/notifications/stock-alert-button";
import { StockWatchlistButton } from "@/components/watchlists/stock-watchlist-button";
import { formatAssetPrice, isCryptoSymbol, toRouteSymbol } from "@/lib/assets";
import type { StockDetailData, StockTimeframe } from "@/lib/stock-data";
import { useRealtimePrice } from "@/hooks/use-realtime-price";
import { cn } from "@/lib/utils";

const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const ranges: StockTimeframe[] = ["1D", "1W", "1M", "3M", "1Y", "5Y"];

function OrderSheet({
  isOpen,
  symbol,
  assetClass,
  price,
  initialSide,
  onClose,
}: {
  isOpen: boolean;
  symbol: string;
  assetClass: "stocks" | "crypto";
  price: number;
  initialSide: "buy" | "sell";
  onClose: () => void;
}) {
  const router = useRouter();
  const [orderType, setOrderType] = useState<"market" | "limit">("market");
  const [quantityMode, setQuantityMode] = useState<"shares" | "dollars">("shares");
  const [quantity, setQuantity] = useState("");
  const [limitPrice, setLimitPrice] = useState("");
  const [side, setSide] = useState<"buy" | "sell">(initialSide);
  const [timeInForce, setTimeInForce] = useState<"day" | "gtc" | "ioc">("day");
  const [step, setStep] = useState<"form" | "preview">("form");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successPulse, setSuccessPulse] = useState(false);
  const [context, setContext] = useState({
    buyingPower: 0,
    positionQty: 0,
    clock: {
      is_open: true,
      next_open: new Date().toISOString(),
    },
  });
  const crypto = assetClass === "crypto";
  const unitLabel = crypto ? "Coins" : "Shares";
  const amount = Number(quantity);
  const parsedLimitPrice = Number(limitPrice);
  const effectivePrice = orderType === "limit" && parsedLimitPrice > 0 ? parsedLimitPrice : price;
  const estimatedCost =
    orderType === "market" && quantityMode === "dollars" && side === "buy"
      ? amount
      : amount * effectivePrice;
  const sellQuantity = orderType === "market" && quantityMode === "dollars" ? amount / Math.max(price, 0.01) : amount;
  const hasPositiveQuantity = Number.isFinite(amount) && amount > 0;
  const hasValidLimit = orderType === "market" || (Number.isFinite(parsedLimitPrice) && parsedLimitPrice > 0);
  const buyTooLarge = side === "buy" && estimatedCost > context.buyingPower;
  const sellTooLarge = side === "sell" && sellQuantity > context.positionQty;
  const validationMessage = !hasPositiveQuantity
    ? "Quantity must be a positive number."
    : !hasValidLimit
      ? "Limit price must be a positive number."
      : buyTooLarge
        ? `Not enough buying power. Available: ${formatAssetPrice(context.buyingPower, assetClass)}`
        : sellTooLarge
          ? `You only hold ${context.positionQty.toLocaleString()} ${unitLabel.toLowerCase()}.`
          : null;
  const submitDisabled = Boolean(validationMessage) || isSubmitting;

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setSide(initialSide);
    setStep("form");
    setError(null);

    async function loadContext() {
      const response = await fetch(`/api/orders/context?symbol=${encodeURIComponent(symbol)}`, {
        cache: "no-store",
      });

      if (response.ok) {
        setContext(await response.json());
      }
    }

    void loadContext();
  }, [initialSide, isOpen, symbol]);

  useEffect(() => {
    if (orderType === "limit") {
      setQuantityMode("shares");
    }
  }, [orderType]);

  function closeSheet() {
    if (!isSubmitting) {
      onClose();
    }
  }

  async function confirmOrder() {
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          side,
          orderType,
          timeInForce,
          qty: quantityMode === "shares" ? quantity : side === "sell" ? String(sellQuantity) : undefined,
          notional: quantityMode === "dollars" && side === "buy" ? quantity : undefined,
          limit_price: orderType === "limit" ? limitPrice : undefined,
          availableBuyingPower: context.buyingPower,
        }),
      });
      const data = (await response.json()) as { message?: string };

      if (!response.ok) {
        setError(data.message ?? "Order rejected.");
        setStep("form");
        return;
      }

      setSuccessPulse(true);
      track("first_trade", { symbol, orderType, side, assetClass });
      showToast("Order submitted", `${side === "buy" ? "Buy" : "Sell"} ${symbol} order sent to Alpaca.`);
      window.dispatchEvent(new CustomEvent("vault-dashboard-refresh"));
      router.refresh();
      window.setTimeout(() => {
        setSuccessPulse(false);
        onClose();
      }, 850);
    } catch {
      setError("Order could not be submitted. Try again.");
      setStep("form");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Sheet open={isOpen} onOpenChange={(open) => (!open ? closeSheet() : undefined)}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{side === "buy" ? "Buy" : "Sell"} {symbol}</SheetTitle>
          <SheetDescription>
            {formatAssetPrice(price, assetClass)} current estimate
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5">
          <AnimatePresence>
            {successPulse ? (
              <motion.div
                className="absolute inset-0 z-10 flex items-center justify-center bg-card/95"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="text-center"
                >
                  <CheckCircle2 className="mx-auto h-16 w-16 text-primary" />
                  <p className="mt-4 text-lg font-semibold text-white">Order submitted</p>
                </motion.div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {step === "form" ? (
            <div className="space-y-5">
              {!crypto && !context.clock.is_open ? (
                <div className="rounded-lg border border-[#FFB020]/30 bg-[#FFB020]/10 p-3 text-sm text-[#FFDB99]">
                  Market closed. Opens at {formatMarketTime(context.clock.next_open)}.
                  {orderType === "market" ? " Market orders may be rejected; use a limit order or wait until open." : ""}
                </div>
              ) : null}

              <SegmentedControl
                label="Side"
                value={side}
                options={[
                  { value: "buy", label: "Buy" },
                  { value: "sell", label: "Sell" },
                ]}
                onChange={(value) => setSide(value as "buy" | "sell")}
              />

              <SegmentedControl
                label="Order type"
                value={orderType}
                options={[
                  { value: "market", label: "Market" },
                  { value: "limit", label: "Limit" },
                ]}
                onChange={(value) => setOrderType(value as "market" | "limit")}
              />

              {orderType === "market" ? (
                <SegmentedControl
                  label="Quantity type"
                  value={quantityMode}
                  options={[
                    { value: "shares", label: unitLabel },
                    { value: "dollars", label: "Dollars" },
                  ]}
                  onChange={(value) => setQuantityMode(value as "shares" | "dollars")}
                />
              ) : null}

              <Field
                label={quantityMode === "dollars" && orderType === "market" ? "Dollars" : unitLabel}
                value={quantity}
                placeholder={quantityMode === "dollars" ? "100.00" : "1"}
                onChange={setQuantity}
              />

              {orderType === "limit" ? (
                <Field
                  label="Limit price"
                  value={limitPrice}
                  placeholder={price.toFixed(2)}
                  onChange={setLimitPrice}
                />
              ) : null}

              <label className="block">
                <span className="text-sm text-muted-foreground">Time in force</span>
                <select
                  className="mt-2 h-12 w-full rounded-md border border-border bg-background px-3 text-white"
                  value={timeInForce}
                  onChange={(event) => setTimeInForce(event.target.value as "day" | "gtc" | "ioc")}
                >
                  <option value="day">Day</option>
                  {!crypto ? <option value="gtc">GTC</option> : null}
                  {crypto ? <option value="ioc">IOC</option> : null}
                </select>
              </label>

              <OrderSummary
                estimatedCost={estimatedCost}
                buyingPower={context.buyingPower}
                positionQty={context.positionQty}
                side={side}
                assetClass={assetClass}
                isMarket={orderType === "market"}
              />

              {crypto ? (
                <p className="rounded-lg border border-border bg-background p-3 text-sm text-muted-foreground">
                  Minimum: 0.0001 {symbol.split("/")[0]} ({formatAssetPrice(0.0001 * price, "crypto")}). Crypto orders support fractional quantities up to 9 decimals.
                </p>
              ) : null}

              {(validationMessage || error) ? (
                <p className="rounded-lg border border-[#FF5000]/30 bg-[#FF5000]/10 p-3 text-sm text-[#FFB199]">
                  {error ?? validationMessage}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-white">Review order</h3>
              <PreviewRow label="Action" value={`${side === "buy" ? "Buy" : "Sell"} ${symbol}`} />
              <PreviewRow label="Order type" value={orderType === "market" ? "Market" : "Limit"} />
              <PreviewRow label="Quantity" value={quantityMode === "dollars" && orderType === "market" ? `${formatAssetPrice(amount, assetClass)} notional` : `${quantity} ${unitLabel.toLowerCase()}`} />
              {orderType === "limit" ? <PreviewRow label="Limit price" value={formatAssetPrice(parsedLimitPrice, assetClass)} /> : null}
              <PreviewRow label="Time in force" value={timeInForce.toUpperCase()} />
              <PreviewRow label="Estimated cost" value={orderType === "market" ? "Market - estimated" : formatAssetPrice(estimatedCost, assetClass)} />
              {error ? (
                <p className="rounded-lg border border-[#FF5000]/30 bg-[#FF5000]/10 p-3 text-sm text-[#FFB199]">
                  {error}
                </p>
              ) : null}
            </div>
          )}
        </div>

        <SheetFooter>
          {step === "form" ? (
            <Button
              className="h-12 w-full"
              type="button"
              disabled={submitDisabled}
              onClick={() => {
                setError(null);
                if (validationMessage) {
                  setError(validationMessage);
                  return;
                }
                setStep("preview");
              }}
            >
              Review
            </Button>
          ) : (
            <div className="grid w-full grid-cols-2 gap-3">
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => setStep("form")}>
                Edit
              </Button>
              <Button type="button" disabled={isSubmitting} onClick={confirmOrder}>
                {isSubmitting ? "Sending..." : "Confirm Order"}
              </Button>
            </div>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function SegmentedControl({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-2 grid grid-cols-2 rounded-md border border-border bg-background p-1">
        {options.map((option) => (
          <button
            key={option.value}
            className={cn(
              "h-10 rounded text-sm font-medium transition active:scale-[0.97]",
              value === option.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white",
            )}
            type="button"
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-sm text-muted-foreground">{label}</span>
      <input
        className="mt-2 h-12 w-full rounded-md border border-border bg-background px-3 text-white outline-none ring-ring transition placeholder:text-muted-foreground focus:ring-2"
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function OrderSummary({
  estimatedCost,
  buyingPower,
  positionQty,
  side,
  assetClass,
  isMarket,
}: {
  estimatedCost: number;
  buyingPower: number;
  positionQty: number;
  side: "buy" | "sell";
  assetClass: "stocks" | "crypto";
  isMarket: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-background p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">Estimated cost</span>
        <span className="font-semibold text-white">
          {isMarket ? "Market - estimated" : formatAssetPrice(estimatedCost, assetClass)}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">Buying power</span>
        <span className="text-white">{formatAssetPrice(buyingPower, assetClass)}</span>
      </div>
      {side === "sell" ? (
        <div className="mt-3 flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Position size</span>
          <span className="text-white">{positionQty.toLocaleString()}</span>
        </div>
      ) : null}
    </div>
  );
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border py-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-right text-sm font-medium text-white">{value}</span>
    </div>
  );
}

function formatMarketTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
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

function formatDescription(description: string | null, expanded: boolean) {
  if (!description) {
    return "Company description is not available yet.";
  }

  if (expanded || description.length <= 220) {
    return description;
  }

  return `${description.slice(0, 220).trim()}...`;
}

function FlashingLivePrice({
  value,
  assetClass,
}: {
  value: number;
  assetClass: "stocks" | "crypto";
}) {
  const [previousValue, setPreviousValue] = useState(value);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);

  useEffect(() => {
    if (value === previousValue) {
      return;
    }

    setFlash(value > previousValue ? "up" : "down");
    setPreviousValue(value);
    const timer = window.setTimeout(() => setFlash(null), 200);

    return () => window.clearTimeout(timer);
  }, [previousValue, value]);

  return (
    <span
      className={cn(
        "inline-flex rounded px-2 transition-colors duration-200",
        flash === "up" ? "bg-primary/20" : "",
        flash === "down" ? "bg-[#FF5000]/20" : "",
      )}
    >
      <AnimatedNumber
        value={value}
        format={(current) => formatAssetPrice(current, assetClass)}
        className="tabular-nums"
      />
    </span>
  );
}

function NewsSection({ symbol, news }: { symbol: string; news: StockDetailData["news"] }) {
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">News</h2>
          <p className="mt-1 text-sm text-muted-foreground">Latest company headlines from Finnhub.</p>
        </div>
        <Link className="text-sm font-medium text-primary" href={`/stocks/${toRouteSymbol(symbol)}/news`}>
          View all news -&gt;
        </Link>
      </div>
      {news.length === 0 ? (
        <div className="mt-5 flex min-h-36 flex-col items-center justify-center rounded-lg border border-border bg-background px-5 py-8 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Newspaper className="h-5 w-5" />
          </div>
          <h3 className="mt-4 font-semibold text-white">No recent news</h3>
          <p className="mt-1 text-sm text-muted-foreground">Fresh headlines will appear here when Finnhub returns them.</p>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-border">
          {news.slice(0, 5).map((article) => (
            <a
              key={article.id}
              className="grid grid-cols-[60px_1fr] gap-3 py-4 transition hover:bg-white/[0.03] sm:grid-cols-[76px_1fr]"
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {article.image ? (
                <div
                  aria-hidden="true"
                  className="h-[60px] w-[60px] rounded-md bg-cover bg-center sm:h-[76px] sm:w-[76px]"
                  style={{ backgroundImage: `url("${article.image}")` }}
                />
              ) : (
                <div className="flex h-[60px] w-[60px] items-center justify-center rounded-md bg-primary/10 text-primary sm:h-[76px] sm:w-[76px]">
                  <Newspaper className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <h3 className="line-clamp-2 font-semibold text-white">{article.headline}</h3>
                <p className="mt-2 text-xs text-muted-foreground">
                  {article.source || "Finnhub"} · {formatRelativeTime(article.datetime)}
                </p>
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

export function StockDetailClient({
  symbol,
  initialData,
}: {
  symbol: string;
  initialData: StockDetailData;
}) {
  const crypto = isCryptoSymbol(symbol);
  const assetClass = crypto ? "crypto" : "stocks";
  const { prices, status } = useRealtimePrice([symbol]);
  const livePrice = prices[symbol];
  const [timeframe, setTimeframe] = useState<StockTimeframe>("1D");
  const [isOrderOpen, setIsOrderOpen] = useState(false);
  const [orderSide, setOrderSide] = useState<"buy" | "sell">("buy");
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const price = livePrice?.price ?? initialData.quote.c ?? 0;
  const dayChange = livePrice ? livePrice.dayChangePercent : (initialData.quote.dp ?? 0) / 100;
  const isPositive = (dayChange ?? 0) >= 0;
  const chartBars = initialData.charts[timeframe] ?? [];

  return (
    <section className="space-y-5">
      <section className="overflow-hidden rounded-lg border border-border bg-card p-5 md:p-8">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.28em] text-muted-foreground">
              {crypto ? "Crypto detail" : "Stock detail"}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <h1 className="text-4xl font-semibold text-white md:text-6xl">{symbol}</h1>
              {crypto ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                  24/7
                </span>
              ) : initialData.market.isExtendedHours ? (
                <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
                  Extended Hours
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-lg text-muted-foreground">{initialData.profile.name}</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <StockAlertButton symbol={symbol} currentPrice={price} />
            <StockWatchlistButton symbol={symbol} />
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{livePrice?.label === "Simulated" ? "Simulated price" : crypto ? "Crypto price" : "Stock price"}</p>
            <p className="mt-2 text-4xl font-semibold text-white">
              <FlashingLivePrice value={price} assetClass={assetClass} />
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {livePrice?.label === "Simulated" ? "Generated sample quote" : crypto && livePrice ? "Crypto market live 24/7" : status === "delayed" ? "Delayed - REST polling" : status === "rate_limited" ? "Slowing down to respect API limits" : livePrice?.label ?? "Price snapshot"}
              {livePrice?.label !== "Simulated" && initialData.market.lastRegularClose ? ` · Last regular close: ${formatAssetPrice(initialData.market.lastRegularClose, "stocks")}` : ""}
            </p>
          </div>
          <div className={cn("text-right", isPositive ? "text-primary" : "text-[#FF5000]")}>
            <p className="text-sm">Today</p>
            <p className="mt-1 text-2xl font-semibold">
              {dayChange === null ? "—" : <AnimatedNumber
                value={dayChange}
                format={(value) => percentFormatter.format(value)}
                className="tabular-nums"
              />}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {ranges.map((range) => (
            <Button
              key={range}
              type="button"
              size="sm"
              variant={timeframe === range ? "default" : "outline"}
              className={timeframe === range ? "" : "bg-transparent"}
              onClick={() => setTimeframe(range)}
            >
              {range}
            </Button>
          ))}
        </div>
        <div className="mt-4 rounded-lg border border-border bg-background p-2">
          <StockPriceChart bars={chartBars} timeframe={timeframe} assetClass={assetClass} />
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-white">Key statistics</h2>
        <div className="mt-4 overflow-x-auto">
          <div className="grid min-w-[680px] grid-cols-2 gap-x-8 gap-y-4 md:min-w-0">
            {initialData.stats.map((stat) => (
              <div key={stat.label} className="flex items-center justify-between gap-3 border-b border-border pb-3">
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground" title={stat.tooltip}>
                  {stat.label}
                  <Info className="h-3.5 w-3.5" />
                </span>
                <span className="text-sm font-medium text-white">{stat.value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <NewsSection symbol={symbol} news={initialData.news} />

      <section className="rounded-lg border border-border bg-card p-5">
        <button
          className="flex w-full items-center justify-between text-left"
          type="button"
          onClick={() => setAboutOpen((current) => !current)}
        >
          <span className="text-xl font-semibold text-white">About {initialData.profile.name}</span>
          <ChevronDown className={cn("h-5 w-5 text-muted-foreground transition", aboutOpen ? "rotate-180" : "")} />
        </button>
        {aboutOpen ? (
          <div className="mt-4 space-y-4 text-sm text-muted-foreground">
            <p>
              {formatDescription(initialData.profile.description, aboutExpanded)}
              {initialData.profile.description && initialData.profile.description.length > 220 ? (
                <button
                  className="ml-2 font-medium text-primary"
                  type="button"
                  onClick={() => setAboutExpanded((current) => !current)}
                >
                  {aboutExpanded ? "Read less" : "Read more"}
                </button>
              ) : null}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <p><span className="text-white">Sector:</span> {initialData.profile.finnhubIndustry ?? "\u2014"}</p>
              <p><span className="text-white">Industry:</span> {initialData.profile.finnhubIndustry ?? "—"}</p>
              <p><span className="text-white">Country:</span> {initialData.profile.country ?? "—"}</p>
              <p><span className="text-white">Exchange:</span> {initialData.profile.exchange ?? "—"}</p>
              <p><span className="text-white">Employees:</span> {initialData.profile.employeeTotal?.toLocaleString() ?? "—"}</p>
            </div>
            {initialData.profile.weburl ? (
              <a className="inline-flex items-center gap-2 text-primary" href={initialData.profile.weburl} target="_blank" rel="noopener noreferrer">
                Website <ExternalLink className="h-4 w-4" />
              </a>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-white">Similar {crypto ? "crypto" : "stocks"}</h2>
        <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
          {initialData.peers.map((peer) => (
            <Link
              key={peer.symbol}
              href={`/stocks/${toRouteSymbol(peer.symbol)}`}
              className="min-w-44 rounded-lg border border-border bg-background p-4 transition hover:bg-white/[0.04] active:scale-[0.97]"
            >
              <p className="font-semibold text-white">{peer.symbol}</p>
              <p className="mt-1 truncate text-sm text-muted-foreground">{peer.name}</p>
              <p className="mt-3 text-lg font-semibold text-white">{formatAssetPrice(peer.price, isCryptoSymbol(peer.symbol) ? "crypto" : "stocks")}</p>
              <p className={cn("mt-1 text-sm", peer.dayChangePercent >= 0 ? "text-primary" : "text-[#FF5000]")}>
                {percentFormatter.format(peer.dayChangePercent)}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          className="h-12 w-full"
          onClick={() => {
            setOrderSide("buy");
            setIsOrderOpen(true);
          }}
        >
          Buy {symbol}
        </Button>
        <Button
          className="h-12 w-full"
          variant="outline"
          onClick={() => {
            setOrderSide("sell");
            setIsOrderOpen(true);
          }}
        >
          Sell {symbol}
        </Button>
      </div>

      <OrderSheet
        isOpen={isOrderOpen}
        symbol={symbol}
        assetClass={assetClass}
        price={price}
        initialSide={orderSide}
        onClose={() => setIsOrderOpen(false)}
      />
    </section>
  );
}
