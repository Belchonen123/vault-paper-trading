"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";

import { StockPriceChart } from "@/components/stocks/stock-price-chart";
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
import type { OptionChainRow, OptionContractDetailData, OptionContractQuote, OptionsChainData } from "@/lib/options-data";
import { formatAssetPrice, toRouteSymbol } from "@/lib/assets";
import { cn } from "@/lib/utils";

const numberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

type OptionsChainClientProps = {
  initialData: OptionsChainData;
};

export function OptionsChainClient({ initialData }: OptionsChainClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedContract, setSelectedContract] = useState<OptionContractQuote | null>(null);
  const [detail, setDetail] = useState<OptionContractDetailData | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const near = searchParams?.get("strikes") !== "all";
  const tabBase = `/stocks/${toRouteSymbol(initialData.underlying)}`;
  const contracts = useMemo(() => (
    initialData.rows.flatMap((row) => [row.call, row.put]).filter(Boolean) as OptionContractQuote[]
  ), [initialData.rows]);

  useEffect(() => {
    const contractSymbol = searchParams?.get("contract")?.toUpperCase();
    if (!contractSymbol || selectedContract) {
      return;
    }

    const contract = contracts.find((item) => item.symbol === contractSymbol);
    if (contract) {
      void openContract(contract);
    }
  }, [contracts, searchParams, selectedContract]);

  async function openContract(contract: OptionContractQuote) {
    setSelectedContract(contract);
    setDetail(null);
    setIsDetailLoading(true);

    try {
      const response = await fetch(`/api/options/contract?symbol=${encodeURIComponent(contract.symbol)}`, {
        cache: "no-store",
      });

      if (response.ok) {
        setDetail((await response.json()) as OptionContractDetailData);
      }
    } finally {
      setIsDetailLoading(false);
    }
  }

  function setExpiration(expiration: string) {
    const params = new URLSearchParams(searchParams?.toString());
    params.set("expiration", expiration);
    router.push(`${tabBase}/options?${params.toString()}`);
  }

  function setStrikeMode(nextNear: boolean) {
    const params = new URLSearchParams(searchParams?.toString());
    if (nextNear) {
      params.delete("strikes");
    } else {
      params.set("strikes", "all");
    }
    router.push(`${tabBase}/options?${params.toString()}`);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.28em] text-muted-foreground">Options chain</p>
            <h1 className="mt-2 text-4xl font-semibold text-white">{initialData.underlying}</h1>
            <p className="mt-2 text-muted-foreground">
              Spot {formatAssetPrice(initialData.spotPrice, "stocks")}
              {initialData.source === "fallback" ? " · indicative fallback chain" : " · Alpaca options data"}
            </p>
          </div>
          <div className="inline-grid h-11 grid-flow-col rounded-md border border-border bg-background p-1">
            <button
              type="button"
              className={cn(
                "min-w-36 rounded px-3 text-sm font-medium transition active:scale-[0.97]",
                near ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white",
              )}
              onClick={() => setStrikeMode(true)}
            >
              Near the money
            </button>
            <button
              type="button"
              className={cn(
                "min-w-32 rounded px-3 text-sm font-medium transition active:scale-[0.97]",
                !near ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white",
              )}
              onClick={() => setStrikeMode(false)}
            >
              Show all strikes
            </button>
          </div>
        </div>

        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {initialData.expirations.map((expiration) => (
            <button
              key={expiration.date}
              type="button"
              className={cn(
                "min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition active:scale-[0.97]",
                expiration.date === initialData.selectedExpiration
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:text-white",
              )}
              onClick={() => setExpiration(expiration.date)}
            >
              {expiration.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="grid min-w-[1160px] grid-cols-[1fr_92px_1fr] border-b border-border bg-white/[0.03] px-3 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <div className="grid grid-cols-7 gap-2 text-right">
            <span className="text-left">Calls</span>
            <span>Bid</span>
            <span>Ask</span>
            <span>Last</span>
            <span>Vol</span>
            <span>OI</span>
            <span>Delta</span>
          </div>
          <div className="text-center">Strike</div>
          <div className="grid grid-cols-7 gap-2 text-right">
            <span>Bid</span>
            <span>Ask</span>
            <span>Last</span>
            <span>Vol</span>
            <span>OI</span>
            <span>Delta</span>
            <span className="text-right">Puts</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <div className="min-w-[1160px] divide-y divide-border">
            {initialData.rows.map((row) => (
              <OptionChainRowView
                key={row.strike}
                row={row}
                onSelect={openContract}
              />
            ))}
          </div>
        </div>
      </div>

      <OptionDetailDrawer
        contract={selectedContract}
        detail={detail}
        isLoading={isDetailLoading}
        initialOrderSide={searchParams?.get("side") === "sell" ? "sell" : null}
        onClose={() => setSelectedContract(null)}
      />
    </section>
  );
}

function OptionChainRowView({
  row,
  onSelect,
}: {
  row: OptionChainRow;
  onSelect: (contract: OptionContractQuote) => void;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[1fr_92px_1fr] px-3 py-2 text-sm",
        row.isAtm ? "bg-[#FFB020]/10 ring-1 ring-inset ring-[#FFB020]/20" : "",
      )}
    >
      <OptionSide contract={row.call} side="call" onSelect={onSelect} />
      <div className={cn("flex items-center justify-center font-semibold", row.isAtm ? "text-[#FFDB99]" : "text-white")}>
        {numberFormatter.format(row.strike)}
      </div>
      <OptionSide contract={row.put} side="put" onSelect={onSelect} />
    </div>
  );
}

function OptionSide({
  contract,
  side,
  onSelect,
}: {
  contract: OptionContractQuote | null;
  side: "call" | "put";
  onSelect: (contract: OptionContractQuote) => void;
}) {
  if (!contract) {
    return <div className="grid grid-cols-7 gap-2 text-right text-muted-foreground">-</div>;
  }

  const values = [
    money(contract.snapshot.bidPrice),
    money(contract.snapshot.askPrice),
    money(contract.snapshot.lastPrice || contract.closePrice),
    compact(contract.snapshot.volume),
    compact(contract.snapshot.openInterest || contract.openInterest),
    contract.snapshot.greeks.delta === null ? "-" : contract.snapshot.greeks.delta.toFixed(2),
  ];

  return (
    <button
      type="button"
      className={cn(
        "grid min-h-11 grid-cols-7 items-center gap-2 rounded px-2 text-right transition hover:bg-white/[0.05] active:scale-[0.99]",
        contract.intrinsic === "itm" ? "bg-primary/[0.06]" : "text-muted-foreground",
        side === "call" ? "" : "",
      )}
      onClick={() => onSelect(contract)}
    >
      {side === "call" ? <span className="truncate text-left font-medium text-white">{contract.symbol}</span> : null}
      {values.map((value, index) => (
        <span key={`${contract.symbol}-${index}`} className={index < 3 ? "text-white" : ""}>
          {value}
        </span>
      ))}
      {side === "put" ? <span className="truncate text-right font-medium text-white">{contract.symbol}</span> : null}
    </button>
  );
}

function OptionDetailDrawer({
  contract,
  detail,
  isLoading,
  initialOrderSide,
  onClose,
}: {
  contract: OptionContractQuote | null;
  detail: OptionContractDetailData | null;
  isLoading: boolean;
  initialOrderSide: "sell" | null;
  onClose: () => void;
}) {
  const [ticketSide, setTicketSide] = useState<"buy" | "sell" | null>(null);
  const active = detail ?? (contract ? {
    contract,
    parsed: {
      underlying: contract.underlying,
      expiration: contract.expiration,
      type: contract.type,
      strike: contract.strike,
    },
    snapshot: contract.snapshot,
    bars: [],
  } : null);

  useEffect(() => {
    if (contract && initialOrderSide) {
      setTicketSide(initialOrderSide);
    }
  }, [contract, initialOrderSide]);

  return (
    <>
      <Sheet open={Boolean(contract)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
        <SheetContent className="md:max-w-xl">
          <SheetHeader>
            <SheetTitle>{contract?.symbol ?? "Option contract"}</SheetTitle>
            <SheetDescription>
              {contract ? `${contract.type.toUpperCase()} · ${contract.expiration} · ${money(contract.strike)} strike` : ""}
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-5">
            {isLoading && !active ? (
              <div className="space-y-3">
                <div className="h-24 animate-pulse rounded-lg bg-white/10" />
                <div className="h-64 animate-pulse rounded-lg bg-white/10" />
              </div>
            ) : active ? (
              <div className="space-y-5">
                <div className="grid grid-cols-3 gap-3">
                  <Metric label="Bid" value={money(active.snapshot.bidPrice)} />
                  <Metric label="Ask" value={money(active.snapshot.askPrice)} />
                  <Metric label="Last" value={money(active.snapshot.lastPrice || active.contract.closePrice)} />
                  <Metric label="Volume" value={compact(active.snapshot.volume)} />
                  <Metric label="OI" value={compact(active.snapshot.openInterest || active.contract.openInterest)} />
                  <Metric
                    label="IV"
                    value={active.snapshot.impliedVolatility === null ? "-" : percentFormatter.format(active.snapshot.impliedVolatility)}
                  />
                </div>
                <div className="rounded-lg border border-border bg-background p-4">
                  <h3 className="font-semibold text-white">Greeks</h3>
                  <div className="mt-3 grid grid-cols-5 gap-2 text-center text-sm">
                    {(["delta", "gamma", "theta", "vega", "rho"] as const).map((greek) => (
                      <div key={greek}>
                        <p className="text-muted-foreground">{greek.toUpperCase()}</p>
                        <p className="mt-1 font-medium text-white">
                          {active.snapshot.greeks[greek] === null ? "-" : active.snapshot.greeks[greek]?.toFixed(3)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background p-2">
                  {active.bars.length > 0 ? (
                    <StockPriceChart bars={active.bars} timeframe="1M" assetClass="options" />
                  ) : (
                    <div className="flex h-52 items-center justify-center text-sm text-muted-foreground">
                      Contract chart loading...
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
          <SheetFooter>
            <div className="grid w-full grid-cols-2 gap-3">
              <Button type="button" onClick={() => setTicketSide("buy")}>Buy</Button>
              <Button type="button" variant="outline" onClick={() => setTicketSide("sell")}>Sell</Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      {active ? (
        <OptionOrderTicket
          isOpen={ticketSide !== null}
          side={ticketSide ?? "buy"}
          contract={active.contract}
          snapshot={active.snapshot}
          onClose={() => setTicketSide(null)}
        />
      ) : null}
    </>
  );
}

function OptionOrderTicket({
  isOpen,
  side,
  contract,
  snapshot,
  onClose,
}: {
  isOpen: boolean;
  side: "buy" | "sell";
  contract: OptionContractDetailData["contract"];
  snapshot: OptionContractDetailData["snapshot"];
  onClose: () => void;
}) {
  const router = useRouter();
  const [orderType, setOrderType] = useState<"market" | "limit">("limit");
  const [qty, setQty] = useState("1");
  const [limitPrice, setLimitPrice] = useState(String(snapshot.askPrice || snapshot.lastPrice || contract.closePrice || 1));
  const [timeInForce, setTimeInForce] = useState<"day" | "gtc">("day");
  const [step, setStep] = useState<"form" | "preview">("form");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const quantity = Number(qty);
  const price = orderType === "limit" ? Number(limitPrice) : snapshot.askPrice || snapshot.lastPrice || contract.closePrice;
  const estimatedCost = quantity * price * 100;
  const validation = !Number.isInteger(quantity) || quantity <= 0
    ? "Quantity must be a positive whole number of contracts."
    : orderType === "limit" && (!Number.isFinite(price) || price <= 0)
      ? "Limit price must be greater than zero."
      : null;

  async function confirmOrder() {
    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          optionSymbol: contract.symbol,
          side,
          orderType,
          qty,
          limit_price: orderType === "limit" ? limitPrice : undefined,
          timeInForce,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };

      if (!response.ok) {
        setError(data.message ?? "Option order rejected.");
        setStep("form");
        return;
      }

      setSuccess(true);
      showToast("Option order submitted", `${side === "buy" ? "Buy" : "Sell"} ${contract.symbol} sent to Alpaca.`);
      window.dispatchEvent(new CustomEvent("vault-dashboard-refresh"));
      router.refresh();
      window.setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 850);
    } catch {
      setError("Option order could not be submitted. Try again.");
      setStep("form");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Sheet open={isOpen} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{side === "buy" ? "Buy" : "Sell"} {contract.symbol}</SheetTitle>
          <SheetDescription>1 contract controls 100 shares.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-5">
          <AnimatePresence>
            {success ? (
              <motion.div
                className="absolute inset-0 z-10 flex items-center justify-center bg-card/95"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <div className="text-center">
                  <CheckCircle2 className="mx-auto h-16 w-16 text-primary" />
                  <p className="mt-4 text-lg font-semibold text-white">Order submitted</p>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
          <div className="mb-5 rounded-lg border border-[#FFB020]/30 bg-[#FFB020]/10 p-3 text-sm text-[#FFDB99]">
            <ShieldAlert className="mr-2 inline h-4 w-4" />
            Options involve substantial risk. Read{" "}
            <a
              className="font-semibold underline"
              href="https://www.theocc.com/company-information/documents-and-archives/options-disclosure-document"
              target="_blank"
              rel="noopener noreferrer"
            >
              Characteristics and Risks of Standardized Options
            </a>.
          </div>
          {side === "sell" ? (
            <div className="mb-5 rounded-lg border border-[#FF5000]/30 bg-[#FF5000]/10 p-3 text-sm text-[#FFB199]">
              <AlertTriangle className="mr-2 inline h-4 w-4" />
              Sell orders assume you hold this contract. Margin requirements may apply in Alpaca paper accounts.
            </div>
          ) : null}
          {step === "form" ? (
            <div className="space-y-5">
              <OptionSegment
                label="Order type"
                value={orderType}
                options={[
                  { value: "market", label: "Market" },
                  { value: "limit", label: "Limit" },
                ]}
                onChange={(value) => setOrderType(value as "market" | "limit")}
              />
              <label className="block">
                <span className="text-sm text-muted-foreground">Quantity</span>
                <input
                  className="mt-2 h-12 w-full rounded-md border border-border bg-background px-3 text-white outline-none ring-ring transition focus:ring-2"
                  inputMode="numeric"
                  value={qty}
                  onChange={(event) => setQty(event.target.value)}
                />
              </label>
              {orderType === "limit" ? (
                <label className="block">
                  <span className="text-sm text-muted-foreground">Limit price per contract</span>
                  <input
                    className="mt-2 h-12 w-full rounded-md border border-border bg-background px-3 text-white outline-none ring-ring transition focus:ring-2"
                    inputMode="decimal"
                    value={limitPrice}
                    onChange={(event) => setLimitPrice(event.target.value)}
                  />
                </label>
              ) : null}
              <label className="block">
                <span className="text-sm text-muted-foreground">Time in force</span>
                <select
                  className="mt-2 h-12 w-full rounded-md border border-border bg-background px-3 text-white"
                  value={timeInForce}
                  onChange={(event) => setTimeInForce(event.target.value as "day" | "gtc")}
                >
                  <option value="day">Day</option>
                  <option value="gtc">GTC</option>
                </select>
              </label>
              <div className="rounded-lg border border-border bg-background p-4">
                <p className="text-sm text-muted-foreground">Estimated cost</p>
                <p className="mt-2 text-2xl font-semibold text-white">{money(estimatedCost)}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Cost: {money(estimatedCost)} ({quantity || 0} contract{quantity === 1 ? "" : "s"} x {money(price || 0)} x 100 shares)
                </p>
              </div>
              {(validation || error) ? (
                <p className="rounded-lg border border-[#FF5000]/30 bg-[#FF5000]/10 p-3 text-sm text-[#FFB199]">
                  {error ?? validation}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-3">
              <h3 className="text-lg font-semibold text-white">Review order</h3>
              <PreviewRow label="Action" value={`${side === "buy" ? "Buy" : "Sell"} ${contract.symbol}`} />
              <PreviewRow label="Contracts" value={qty} />
              <PreviewRow label="Order type" value={orderType.toUpperCase()} />
              {orderType === "limit" ? <PreviewRow label="Limit" value={money(price)} /> : null}
              <PreviewRow label="Time in force" value={timeInForce.toUpperCase()} />
              <PreviewRow label="Estimated cost" value={money(estimatedCost)} />
            </div>
          )}
        </div>
        <SheetFooter>
          {step === "form" ? (
            <Button
              type="button"
              className="h-12 w-full"
              disabled={Boolean(validation)}
              onClick={() => {
                if (validation) {
                  setError(validation);
                  return;
                }
                setError(null);
                setStep("preview");
              }}
            >
              Review
            </Button>
          ) : (
            <div className="grid w-full grid-cols-2 gap-3">
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => setStep("form")}>Edit</Button>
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

function OptionSegment({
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

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-semibold text-white">{value}</p>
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

function money(value: number) {
  return Number.isFinite(value) ? formatAssetPrice(value, "stocks") : "-";
}

function compact(value: number) {
  return value > 0
    ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value)
    : "-";
}
