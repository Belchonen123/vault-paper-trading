"use client";

import { useMemo, useState } from "react";
import { Bell, Trash2 } from "lucide-react";
import { useMutation, useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { showToast } from "@/components/ui/toast-provider";
import { formatAssetPrice, isCryptoSymbol } from "@/lib/assets";
import { trackProductEvent } from "@/lib/observability/client-events";
import { cn } from "@/lib/utils";

const userId = "demo-user";

type AlertCondition = "above" | "below" | "change_percent";

const alertTabs: Array<{ value: AlertCondition; label: string; suffix: string }> = [
  { value: "above", label: "Above", suffix: "$" },
  { value: "below", label: "Below", suffix: "$" },
  { value: "change_percent", label: "Day move %", suffix: "%" },
];

export function StockAlertButton({ symbol, currentPrice }: { symbol: string; currentPrice: number }) {
  const alerts = useQuery(api.notifications.listPriceAlerts, { userId, symbol });
  const createPriceAlert = useMutation(api.notifications.createPriceAlert);
  const deletePriceAlert = useMutation(api.notifications.deletePriceAlert);
  const [isOpen, setIsOpen] = useState(false);
  const [condition, setCondition] = useState<AlertCondition>("above");
  const [value, setValue] = useState("");
  const typedAlerts = useMemo(() => (alerts ?? []) as Doc<"priceAlerts">[], [alerts]);
  const hasActiveAlerts = typedAlerts.some((alert) => !alert.triggered);
  const assetClass = isCryptoSymbol(symbol) ? "crypto" : "stocks";

  async function saveAlert() {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      showToast("Alert needs a value", "Enter a positive number before saving.");
      return;
    }

    await createPriceAlert({ userId, symbol, condition, value: numeric });
    trackProductEvent("alert_set", { symbol, condition });
    setValue("");
    showToast("Alert saved", `${symbol} alert is active.`);
  }

  async function removeAlert(alertId: Id<"priceAlerts">) {
    await deletePriceAlert({ alertId });
    showToast("Alert deleted", `${symbol} alert removed.`);
  }

  return (
    <>
      <Button
        type="button"
        variant={hasActiveAlerts ? "default" : "outline"}
        className={cn(hasActiveAlerts ? "bg-[#FFB020] text-black hover:bg-[#FFB020]/90" : "bg-background")}
        onClick={() => setIsOpen(true)}
        aria-label={hasActiveAlerts ? `Manage alerts for ${symbol}` : `Set alert for ${symbol}`}
      >
        <Bell className={cn("h-4 w-4", hasActiveAlerts ? "fill-current" : "")} />
        Alerts
      </Button>

      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{hasActiveAlerts ? `Manage alerts for ${symbol}` : `Set alert for ${symbol}`}</SheetTitle>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-5">
            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-sm text-muted-foreground">Current estimate</p>
              <p className="mt-1 text-2xl font-semibold text-white">{formatAssetPrice(currentPrice, assetClass)}</p>
            </div>

            <div className="mt-5">
              <p className="text-sm text-muted-foreground">Alert type</p>
              <div className="mt-2 grid grid-cols-3 rounded-md border border-border bg-background p-1">
                {alertTabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    className={cn(
                      "min-h-11 rounded text-sm font-medium transition active:scale-[0.97]",
                      condition === tab.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white",
                    )}
                    onClick={() => setCondition(tab.value)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="mt-5 block">
              <span className="text-sm text-muted-foreground">
                {condition === "change_percent" ? "Percent move" : "Price"}
              </span>
              <div className="mt-2 flex h-12 items-center rounded-md border border-border bg-background px-3">
                <span className="text-muted-foreground">{condition === "change_percent" ? "" : "$"}</span>
                <input
                  className="h-full min-w-0 flex-1 bg-transparent px-2 text-white outline-none placeholder:text-muted-foreground"
                  inputMode="decimal"
                  placeholder={condition === "change_percent" ? "5" : currentPrice ? currentPrice.toFixed(2) : "200.00"}
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                />
                {condition === "change_percent" ? <span className="text-muted-foreground">%</span> : null}
              </div>
            </label>

            <div className="mt-6">
              <h3 className="font-semibold text-white">Active alerts</h3>
              {!alerts ? (
                <div className="mt-3 h-14 animate-pulse rounded-md bg-white/10" />
              ) : typedAlerts.length === 0 ? (
                <div className="mt-3 rounded-lg border border-border bg-background p-4 text-sm text-muted-foreground">
                  No alerts yet. Save one above and Vault will watch it for you.
                </div>
              ) : (
                <div className="mt-3 divide-y divide-border rounded-lg border border-border bg-background">
                  {typedAlerts.map((alert) => (
                    <div key={alert._id} className="flex items-center justify-between gap-3 p-3">
                      <div>
                        <p className="font-medium text-white">{formatAlert(alert)}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {alert.triggered ? "Triggered" : "Watching"} since {new Date(alert.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-white/5 hover:text-[#FF5000]"
                        onClick={() => void removeAlert(alert._id)}
                        aria-label={`Delete ${formatAlert(alert)}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <SheetFooter>
            <Button className="h-12 w-full" type="button" onClick={() => void saveAlert()}>
              Save alert
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}

function formatAlert(alert: Doc<"priceAlerts">) {
  if (alert.condition === "change_percent") {
    return `Moves more than ${alert.value}% in a day`;
  }

  return `${alert.symbol} ${alert.condition} ${formatAssetPrice(alert.value, isCryptoSymbol(alert.symbol) ? "crypto" : "stocks")}`;
}
