"use client";

import Link from "next/link";
import { ArrowLeft, FlaskConical, Play, Power, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast-provider";
import type { AutopilotView } from "@/lib/autopilot/runner";
import { cn } from "@/lib/utils";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
const CODE_KEY = "vault-autopilot-code";

export function AutopilotClient() {
  const [view, setView] = useState<AutopilotView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ enabled: boolean; mode: "simulate" | "paper"; maxOrderNotional: number; toggles: Record<string, boolean> } | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/autopilot", { cache: "no-store" });
      const data = (await response.json()) as AutopilotView & { message?: string };
      if (!response.ok) throw new Error(data.message ?? "Autopilot results could not be loaded.");
      setView(data);
      setDraft({
        enabled: data.settings.enabled,
        mode: data.settings.mode,
        maxOrderNotional: data.settings.maxOrderNotional,
        toggles: Object.fromEntries(data.methods.map((method) => [method.methodId, method.active])),
      });
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Autopilot results could not be loaded.");
    }
  }, []);

  useEffect(() => {
    void load();
    try {
      setCode(window.sessionStorage.getItem(CODE_KEY) ?? "");
    } catch {
      // Storage can be blocked; the code field still works.
    }
  }, [load]);

  function rememberCode(value: string) {
    setCode(value);
    try {
      window.sessionStorage.setItem(CODE_KEY, value);
    } catch {
      // Ignore blocked storage.
    }
  }

  async function post(path: string, body: Record<string, unknown>, label: string) {
    setBusy(label);
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, code }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(data.message ?? "That did not work.");
      showToast(data.message ?? "Saved.");
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "That did not work.");
    } finally {
      setBusy(null);
    }
  }

  function save(extra: Record<string, unknown> = {}, label = "save") {
    if (!draft) return;
    return post(
      "/api/autopilot/settings",
      { enabled: draft.enabled, mode: draft.mode, maxOrderNotional: draft.maxOrderNotional, methodToggles: draft.toggles, ...extra },
      label,
    );
  }

  const settings = view?.settings;
  const locked = !view?.canChangeSettings;

  return (
    <main className="min-h-screen bg-background px-4 pb-28 pt-6 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-white">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Dashboard
        </Link>

        <header className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-sm font-medium uppercase tracking-[0.24em] text-muted-foreground">
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
              Autopilot experiments
            </p>
            <h1 className="mt-3 text-3xl font-semibold text-white sm:text-4xl">Eight trading methods, tested side by side</h1>
            <p className="mt-3 text-muted-foreground">
              Every weekday afternoon, each method looks at the same market data and decides whether to buy, sell or wait, using the
              same strategy code as the backtester. Each one has its own $1,000 budget, so the results are directly comparable.
              Paper money only.
            </p>
          </div>
          <StatusBadge enabled={Boolean(settings?.enabled)} mode={settings?.mode ?? "simulate"} />
        </header>

        {view && !view.configured ? (
          <p className="mt-6 rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
            Autopilot is installed but not switched on for this site yet: the server still needs its settings. Results will appear here once it runs.
          </p>
        ) : null}

        {loadError ? (
          <p role="alert" className="mt-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-white">
            {loadError}
          </p>
        ) : null}

        <section className="mt-6 rounded-lg border border-border bg-card p-5" aria-labelledby="leaderboard-heading">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
            <h2 id="leaderboard-heading" className="text-xl font-semibold text-white">Leaderboard</h2>
            <p className="text-sm text-muted-foreground">
              {settings?.lastRunSummary ?? "No run yet."}
            </p>
          </div>

          {!view ? (
            <p className="mt-4 text-sm text-muted-foreground">Loading results…</p>
          ) : view.leaderboard.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Results appear here after the first run. Turn autopilot on below; it runs every weekday at about 3:15 pm New York time.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">Method</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Value</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Return</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">vs. holding {view.leaderboard[0]?.symbol}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Invested</th>
                    <th scope="col" className="py-2 text-right font-medium">Trades</th>
                  </tr>
                </thead>
                <tbody>
                  {view.leaderboard.map((row, index) => (
                    <tr key={row.methodId} className="border-t border-border">
                      <td className="py-3 pr-3 text-white">
                        <span className="mr-2 text-muted-foreground">{index + 1}.</span>
                        {row.label}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums text-white">{money.format(row.equity)}</td>
                      <td className={cn("py-3 pr-3 text-right tabular-nums", tone(row.totalReturn))}>{percent.format(row.totalReturn)}</td>
                      <td className={cn("py-3 pr-3 text-right tabular-nums", tone(row.vsHold ?? 0))}>
                        {row.vsHold === null ? "–" : percent.format(row.vsHold)}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums text-muted-foreground">{money.format(row.invested)}</td>
                      <td className="py-3 text-right tabular-nums text-muted-foreground">{row.tradeCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                Early results are mostly noise: a few weeks of trades cannot show that one method is better. Not investment advice.
              </p>
            </div>
          )}
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
          <section className="rounded-lg border border-border bg-card p-5" aria-labelledby="trades-heading">
            <h2 id="trades-heading" className="text-xl font-semibold text-white">Recent trades</h2>
            {view && view.trades.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No trades yet. Many methods wait days or weeks for their signal.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {(view?.trades ?? []).map((trade, index) => (
                  <li key={`${trade.methodId}-${trade.date}-${index}`} className="py-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-white">
                        <span className={trade.side === "buy" ? "text-primary" : "text-destructive"}>{trade.side === "buy" ? "Bought" : "Sold"}</span>{" "}
                        {money.format(trade.notional)} of {trade.symbol}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {trade.date} · {trade.mode === "paper" ? `paper order ${trade.status}` : "simulated"}
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground">{trade.label}: {trade.reason}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-border bg-card p-5" aria-labelledby="controls-heading">
            <h2 id="controls-heading" className="text-xl font-semibold text-white">Controls</h2>
            {locked ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Only the site owner can change these settings. Results above update automatically.
              </p>
            ) : null}

            {draft && view ? (
              <form
                className="mt-4 space-y-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
              >
                <fieldset disabled={locked || busy !== null} className="space-y-5 disabled:opacity-70">
                  <label className="flex min-h-11 items-center justify-between gap-3">
                    <span className="text-sm text-white">Autopilot</span>
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-[var(--primary)]"
                      checked={draft.enabled}
                      onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
                    />
                  </label>

                  <div>
                    <p className="text-sm text-white" id="mode-label">What each trade does</p>
                    <div className="mt-2 grid gap-2" role="radiogroup" aria-labelledby="mode-label">
                      <label className="flex min-h-11 items-start gap-3 rounded-md border border-border p-3">
                        <input type="radio" name="mode" className="mt-1" checked={draft.mode === "simulate"} onChange={() => setDraft({ ...draft, mode: "simulate" })} />
                        <span className="text-sm">
                          <span className="block text-white">Simulate</span>
                          <span className="text-muted-foreground">Recorded at the day&apos;s price. Nothing is sent to Alpaca.</span>
                        </span>
                      </label>
                      <label className="flex min-h-11 items-start gap-3 rounded-md border border-border p-3">
                        <input
                          type="radio"
                          name="mode"
                          className="mt-1"
                          checked={draft.mode === "paper"}
                          disabled={!view.paperOrdersAllowed}
                          onChange={() => setDraft({ ...draft, mode: "paper" })}
                        />
                        <span className="text-sm">
                          <span className="block text-white">Paper orders</span>
                          <span className="text-muted-foreground">
                            {view.paperOrdersAllowed
                              ? "Places real orders on the Alpaca paper account (play money)."
                              : "Off on this server. Set AUTOPILOT_PAPER_ORDERS=true to allow it."}
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>

                  <label className="block">
                    <span className="text-sm text-white">Largest single order</span>
                    <input
                      type="number"
                      min={10}
                      max={10000}
                      step={10}
                      inputMode="decimal"
                      className="mt-2 min-h-11 w-full rounded-md border border-border bg-background px-3 text-white"
                      value={draft.maxOrderNotional}
                      onChange={(event) => setDraft({ ...draft, maxOrderNotional: Number(event.target.value) })}
                    />
                  </label>

                  <fieldset>
                    <legend className="text-sm text-white">Methods in the experiment</legend>
                    <ul className="mt-2 space-y-1">
                      {view.methods.map((method) => (
                        <li key={method.methodId}>
                          <label className="flex min-h-11 items-center gap-3 text-sm">
                            <input
                              type="checkbox"
                              checked={draft.toggles[method.methodId] ?? true}
                              onChange={(event) => setDraft({ ...draft, toggles: { ...draft.toggles, [method.methodId]: event.target.checked } })}
                            />
                            <span className="text-white">{method.label}</span>
                            <span className="ml-auto text-xs text-muted-foreground">{method.symbol}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>

                  {!locked ? (
                    <label className="block">
                      <span className="text-sm text-white">Operator code</span>
                      <input
                        type="password"
                        autoComplete="current-password"
                        className="mt-2 min-h-11 w-full rounded-md border border-border bg-background px-3 text-white"
                        value={code}
                        onChange={(event) => rememberCode(event.target.value)}
                      />
                    </label>
                  ) : null}

                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" className="min-h-11">
                      <Power className="h-4 w-4" aria-hidden="true" />
                      {busy === "save" ? "Saving…" : "Save settings"}
                    </Button>
                    <Button type="button" variant="outline" className="min-h-11" onClick={() => void post("/api/autopilot/run", {}, "run")}>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      {busy === "run" ? "Running…" : "Run now"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      onClick={() => {
                        if (window.confirm("Start a new experiment? Every method goes back to its budget and the trade list is cleared.")) {
                          void save({ reset: true }, "reset");
                        }
                      }}
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Reset
                    </Button>
                  </div>
                </fieldset>
              </form>
            ) : null}
          </section>
        </div>
      </div>
    </main>
  );
}

function StatusBadge({ enabled, mode }: { enabled: boolean; mode: "simulate" | "paper" }) {
  return (
    <div
      className={cn(
        "inline-flex min-h-10 items-center gap-2 self-start rounded-full border px-4 text-sm font-medium",
        enabled ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground",
      )}
    >
      <span className={cn("h-2 w-2 rounded-full", enabled ? "bg-primary" : "bg-muted-foreground")} aria-hidden="true" />
      {enabled ? `On · ${mode === "paper" ? "paper orders" : "simulated"}` : "Off"}
    </div>
  );
}

function tone(value: number) {
  if (value > 0) return "text-primary";
  if (value < 0) return "text-destructive";
  return "text-muted-foreground";
}
