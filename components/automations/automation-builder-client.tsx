"use client";

import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  Bell,
  GripVertical,
  Play,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast-provider";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { automationPreview, actionSummary, conditionSummary, triggerSummary } from "@/lib/automations/preview";
import { automationTemplates } from "@/lib/automations/templates";
import type {
  AutomationAction,
  AutomationCondition,
  AutomationConfig,
  AutomationTrigger,
  ConditionLogic,
} from "@/lib/automations/types";
import { cn } from "@/lib/utils";

const userId = "demo-user";

type ConvexAutomation = {
  _id: Id<"automations">;
  name: string;
  status: "active" | "paused";
  trigger: AutomationTrigger;
  conditions: { logic: ConditionLogic; items: AutomationCondition[] };
  actions: AutomationAction[];
  dailyOrderLimit: number;
  maxOrderNotional: number;
  public: boolean;
  lastRun?: number;
  runCount: number;
  createdAt: number;
};

const defaultAutomation: AutomationConfig = {
  name: "Buy AAPL dip",
  status: "paused",
  trigger: { type: "price_event", symbol: "AAPL", field: "day_change_percent", operator: "below", value: -3 },
  conditions: [{ id: "cash", type: "account", field: "buying_power", operator: ">", value: 500 }],
  conditionLogic: "AND",
  actions: [{ id: "buy-aapl", type: "order", side: "buy", symbol: "AAPL", quantityType: "shares", value: 1 }],
  dailyOrderLimit: 5,
  maxOrderNotional: 1000,
  public: false,
  runCount: 0,
  createdAt: Date.now(),
};

export function AutomationBuilderClient() {
  const automations = useQuery(api.automations.listAutomations, { userId }) as ConvexAutomation[] | undefined;
  const upsertAutomation = useMutation(api.automations.upsertAutomation);
  const setAutomationStatus = useMutation(api.automations.setAutomationStatus);
  const deleteAutomation = useMutation(api.automations.deleteAutomation);
  const pauseAll = useMutation(api.automations.pauseAll);
  const [draft, setDraft] = useState<AutomationConfig>(defaultAutomation);
  const [editingId, setEditingId] = useState<Id<"automations"> | null>(null);
  const [understood, setUnderstood] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const normalizedDraft = useMemo(() => ({ ...draft, conditions: draft.conditions ?? [], actions: draft.actions ?? [] }), [draft]);

  function edit(automation: ConvexAutomation) {
    setEditingId(automation._id);
    setDraft(fromConvexAutomation(automation));
    setUnderstood(automation.status === "active");
    setTestResult(null);
  }

  async function save(status = draft.status) {
    if (status === "active" && !understood) {
      showToast("Confirm safety first", "Check the I understand box before activating automation.");
      return;
    }

    const id = await upsertAutomation({
      id: editingId ?? undefined,
      userId,
      name: draft.name,
      status,
      trigger: draft.trigger,
      conditions: { logic: draft.conditionLogic, items: draft.conditions },
      actions: draft.actions,
      dailyOrderLimit: draft.dailyOrderLimit,
      maxOrderNotional: draft.maxOrderNotional,
      public: draft.public,
    });

    setEditingId(id);
    setDraft((current) => ({ ...current, status }));
    showToast("Automation saved", status === "active" ? "Rule is active and will be evaluated every minute." : "Rule saved as paused.");
  }

  async function test(scenario: "current" | "price_drop" | "cash_rich" = "current") {
    const response = await fetch("/api/automations/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ automation: normalizedDraft, scenario }),
    });
    const payload = await response.json();
    const result = payload.result;
    setTestResult(`${result.summary} ${result.actionResults.map((item: { message: string }) => item.message).join(" ")}`);
  }

  async function executeSimulation() {
    const response = await fetch("/api/automations/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        automation: normalizedDraft,
        automationId: editingId,
        scenario: "price_drop",
      }),
    });
    const payload = await response.json();
    const result = payload.result;
    setTestResult(`${result.summary} ${result.actionResults.map((item: { message: string }) => item.message).join(" ")}`);
    showToast("Automation executed", "The matched actions were run through the paper-order path.");
  }

  return (
    <main className="min-h-screen bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-primary">Automation builder</p>
            <h1 className="mt-2 text-4xl font-semibold text-white">IF-THEN trading rules, no code required</h1>
            <p className="mt-2 max-w-3xl text-muted-foreground">
              Compose triggers, conditions, and actions as visual blocks. Test safely before activating anything.
            </p>
          </div>
          <div className="flex gap-2">
            <Link className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-4 text-sm font-medium text-muted-foreground hover:text-white" href="/automations/explore">
              Explore
            </Link>
            <Button variant="outline" onClick={() => void pauseAll({ userId })}>
              <AlertTriangle className="h-4 w-4" />
              Kill switch
            </Button>
          </div>
        </header>

        <section className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <aside className="flex flex-col gap-4">
            <Panel title="Your automations">
              {!automations ? (
                <div className="h-24 animate-pulse rounded-md bg-white/10" />
              ) : automations.length === 0 ? (
                <EmptyCard text="No automations yet. Start from a template or save the draft." />
              ) : (
                <div className="space-y-3">
                  {automations.map((automation) => (
                    <div key={automation._id} className="rounded-lg border border-border bg-background p-4 transition hover:border-primary/60">
                      <button className="w-full text-left" onClick={() => edit(automation)} type="button">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-white">{automation.name}</p>
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{triggerSummary(automation.trigger)}</p>
                        </div>
                        <span className={cn("rounded-full px-2 py-1 text-xs", automation.status === "active" ? "bg-primary/15 text-primary" : "bg-white/10 text-muted-foreground")}>
                          {automation.status}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                        <span>{automation.runCount} runs</span>
                        <span>{automation.lastRun ? new Date(automation.lastRun).toLocaleString() : "Never run"}</span>
                      </div>
                      </button>
                      <div className="mt-3 flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void setAutomationStatus({
                            id: automation._id,
                            status: automation.status === "active" ? "paused" : "active",
                          })}
                        >
                          {automation.status === "active" ? "Pause" : "Activate"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (window.confirm(`Delete ${automation.name}?`)) {
                              void deleteAutomation({ id: automation._id });
                            }
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="Templates">
              <div className="space-y-2">
                {automationTemplates.map((template) => (
                  <button
                    key={template.name}
                    className="w-full rounded-md border border-border bg-background p-3 text-left text-sm transition hover:border-primary/60"
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setDraft({ ...template, name: template.name, createdAt: Date.now(), public: false });
                      setUnderstood(false);
                    }}
                  >
                    <p className="font-medium text-white">{template.name}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{automationPreview(template)}</p>
                  </button>
                ))}
              </div>
            </Panel>
          </aside>

          <section className="flex flex-col gap-4">
            <Panel title="Editor">
              <label className="block">
                <span className="text-sm text-muted-foreground">Automation name</span>
                <input className="mt-2 h-11 w-full rounded-md border border-border bg-background px-3 text-white outline-none focus:border-primary" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
              </label>
              <div className="mt-5 grid gap-4 xl:grid-cols-3">
                <TriggerBlock trigger={draft.trigger} onChange={(trigger) => setDraft({ ...draft, trigger })} />
                <ConditionsBlock draft={draft} setDraft={setDraft} />
                <ActionsBlock draft={draft} setDraft={setDraft} />
              </div>
            </Panel>

            <Panel title="Live preview">
              <div className="rounded-lg border border-border bg-background p-4 text-sm text-white">
                {automationPreview(normalizedDraft)}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <NumberField label="Daily order limit" value={draft.dailyOrderLimit} onChange={(value) => setDraft({ ...draft, dailyOrderLimit: value })} />
                <NumberField label="Max order notional" value={draft.maxOrderNotional} onChange={(value) => setDraft({ ...draft, maxOrderNotional: value })} />
                <label className="flex min-h-11 items-center justify-between rounded-md border border-border bg-background px-3 text-sm text-white">
                  Public share
                  <input type="checkbox" checked={draft.public} onChange={(event) => setDraft({ ...draft, public: event.target.checked })} className="h-4 w-4 accent-primary" />
                </label>
                <label className="flex min-h-11 items-center justify-between rounded-md border border-border bg-background px-3 text-sm text-white">
                  I understand
                  <input type="checkbox" checked={understood} onChange={(event) => setUnderstood(event.target.checked)} className="h-4 w-4 accent-primary" />
                </label>
              </div>
              {testResult ? <div className="mt-4 rounded-lg border border-primary/30 bg-primary/10 p-4 text-sm text-white">{testResult}</div> : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={() => void test("current")}>
                  <Wand2 className="h-4 w-4" />
                  Test with current market
                </Button>
                <Button variant="outline" onClick={() => void test("price_drop")}>Simulate 5% drop</Button>
                <Button variant="outline" onClick={() => void executeSimulation()}>Simulate & execute</Button>
                <Button variant="outline" onClick={() => void save("paused")}>Save paused</Button>
                <Button onClick={() => void save("active")}>
                  <Play className="h-4 w-4" />
                  Activate
                </Button>
                {editingId ? (
                  <Link className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-background px-4 text-sm font-medium text-muted-foreground hover:text-white" href={`/automations/share/${editingId}`}>
                    <Share2 className="h-4 w-4" />
                    Share
                  </Link>
                ) : null}
              </div>
            </Panel>

            {editingId ? (
              <RunHistory automationId={editingId} />
            ) : null}
          </section>
        </section>
      </div>
    </main>
  );
}

function TriggerBlock({ trigger, onChange }: { trigger: AutomationTrigger; onChange: (trigger: AutomationTrigger) => void }) {
  return (
    <Block title="Trigger" icon={<Bell className="h-4 w-4" />}>
      <select className="input" value={trigger.type} onChange={(event) => onChange(defaultTrigger(event.target.value as AutomationTrigger["type"]))}>
        <option value="price_event">Price event</option>
        <option value="schedule">Schedule</option>
        <option value="position_event">Position event</option>
        <option value="account_event">Account event</option>
        <option value="news_event">News event</option>
      </select>
      {"symbol" in trigger ? <TextField label="Symbol" value={trigger.symbol} onChange={(symbol) => onChange({ ...trigger, symbol: symbol.toUpperCase() } as AutomationTrigger)} /> : null}
      {"value" in trigger ? <NumberField label="Value" value={Number(trigger.value ?? 0)} onChange={(value) => onChange({ ...trigger, value } as AutomationTrigger)} /> : null}
      {trigger.type === "schedule" ? <TextField label="Time" value={trigger.time ?? "09:30"} onChange={(time) => onChange({ ...trigger, time })} /> : null}
      <p className="text-xs text-muted-foreground">{triggerSummary(trigger)}</p>
    </Block>
  );
}

function ConditionsBlock({ draft, setDraft }: { draft: AutomationConfig; setDraft: (draft: AutomationConfig) => void }) {
  return (
    <Block title="Conditions" icon={<Sparkles className="h-4 w-4" />}>
      <select className="input" value={draft.conditionLogic} onChange={(event) => setDraft({ ...draft, conditionLogic: event.target.value as "AND" | "OR" })}>
        <option value="AND">AND</option>
        <option value="OR">OR</option>
      </select>
      {draft.conditions.map((condition, index) => (
        <MiniBlock key={condition.id} onDelete={() => setDraft({ ...draft, conditions: draft.conditions.filter((item) => item.id !== condition.id) })}>
          <GripVertical className="h-4 w-4 text-muted-foreground" />
          <span>{index > 0 ? `${draft.conditionLogic} ` : ""}{conditionSummary(condition)}</span>
        </MiniBlock>
      ))}
      <Button variant="outline" onClick={() => setDraft({ ...draft, conditions: [...draft.conditions, { id: crypto.randomUUID(), type: "account", field: "buying_power", operator: ">", value: 1000 }] })}>
        <Plus className="h-4 w-4" />
        Add condition
      </Button>
    </Block>
  );
}

function ActionsBlock({ draft, setDraft }: { draft: AutomationConfig; setDraft: (draft: AutomationConfig) => void }) {
  return (
    <Block title="Actions" icon={<Play className="h-4 w-4" />}>
      {draft.actions.map((action) => (
        <MiniBlock key={action.id} onDelete={() => setDraft({ ...draft, actions: draft.actions.filter((item) => item.id !== action.id) })}>
          <GripVertical className="h-4 w-4 text-muted-foreground" />
          <span>{actionSummary(action)}</span>
        </MiniBlock>
      ))}
      <Button variant="outline" onClick={() => setDraft({ ...draft, actions: [...draft.actions, { id: crypto.randomUUID(), type: "notification", title: "Automation matched", body: "Your automation conditions were met." }] })}>
        <Plus className="h-4 w-4" />
        Add action
      </Button>
    </Block>
  );
}

function RunHistory({ automationId }: { automationId: Id<"automations"> }) {
  const runs = useQuery(api.automations.listRuns, { automationId });
  return (
    <Panel title="Run history">
      {!runs ? <div className="h-16 animate-pulse rounded-md bg-white/10" /> : runs.length === 0 ? <EmptyCard text="No runs logged yet." /> : (
        <div className="divide-y divide-border">
          {runs.map((run) => (
            <div key={run._id} className="grid gap-2 py-3 text-sm sm:grid-cols-[180px_120px_1fr]">
              <span className="text-muted-foreground">{new Date(run.triggeredAt).toLocaleString()}</span>
              <span className={run.conditionsMet ? "text-primary" : "text-[#FFB020]"}>{run.conditionsMet ? "Matched" : "Checked"}</span>
              <span className="text-muted-foreground">{run.error ?? JSON.stringify(run.actionResult ?? {})}</span>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-lg border border-border bg-card p-5"><h2 className="text-xl font-semibold text-white">{title}</h2><div className="mt-4">{children}</div></section>;
}

function Block({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return <div className="rounded-lg border border-border bg-background p-4"><div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">{icon}{title}</div><div className="space-y-3">{children}</div></div>;
}

function MiniBlock({ children, onDelete }: { children: React.ReactNode; onDelete: () => void }) {
  return <div className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border bg-card px-3 text-sm text-white"><div className="flex items-center gap-2">{children}</div><button className="text-muted-foreground hover:text-[#FF5000]" onClick={onDelete} type="button"><Trash2 className="h-4 w-4" /></button></div>;
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="block"><span className="text-xs text-muted-foreground">{label}</span><input className="input mt-1" value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <label className="block"><span className="text-xs text-muted-foreground">{label}</span><input className="input mt-1" type="number" value={value} onChange={(event) => onChange(Number(event.target.value))} /></label>;
}

function EmptyCard({ text }: { text: string }) {
  return <div className="rounded-lg border border-border bg-background p-4 text-sm text-muted-foreground">{text}</div>;
}

function defaultTrigger(type: AutomationTrigger["type"]): AutomationTrigger {
  if (type === "schedule") return { type, schedule: "market_open", time: "09:30" };
  if (type === "position_event") return { type, symbol: "AAPL", event: "pnl_crosses", value: 20 };
  if (type === "account_event") return { type, field: "cash", operator: "above", value: 5000 };
  if (type === "news_event") return { type, symbol: "AAPL", keyword: "earnings" };
  return { type, symbol: "AAPL", field: "day_change_percent", operator: "below", value: -3 };
}

function fromConvexAutomation(automation: ConvexAutomation): AutomationConfig {
  return {
    _id: automation._id,
    name: automation.name,
    status: automation.status,
    trigger: automation.trigger,
    conditions: automation.conditions.items ?? [],
    conditionLogic: automation.conditions.logic ?? "AND",
    actions: automation.actions,
    dailyOrderLimit: automation.dailyOrderLimit,
    maxOrderNotional: automation.maxOrderNotional,
    public: automation.public,
    lastRun: automation.lastRun,
    runCount: automation.runCount,
    createdAt: automation.createdAt,
  };
}
