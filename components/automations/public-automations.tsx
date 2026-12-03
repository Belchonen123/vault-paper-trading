import Link from "next/link";
import { Copy, Share2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { automationPreview, triggerSummary } from "@/lib/automations/preview";
import { automationTemplates } from "@/lib/automations/templates";
import type { AutomationConfig } from "@/lib/automations/types";

type PublicAutomation = AutomationConfig & { _id?: string };
type StoredAutomation = Omit<AutomationConfig, "conditions" | "conditionLogic"> & {
  _id?: string;
  conditions: AutomationConfig["conditions"] | { logic?: "AND" | "OR"; items?: AutomationConfig["conditions"] };
  conditionLogic?: "AND" | "OR";
};

export function ExploreAutomations({ automations }: { automations: StoredAutomation[] }) {
  const items = (automations.length ? automations.map(normalizeAutomation) : automationTemplates);

  return (
    <main className="min-h-screen bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-primary">Automation gallery</p>
            <h1 className="mt-2 text-4xl font-semibold text-white">Top public automations</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">Browse shared rules, then fork a copy into your own workspace.</p>
          </div>
          <Link className="text-sm font-medium text-primary" href="/dashboard/automations">Open builder</Link>
        </header>
        <section className="mt-6 grid gap-4 md:grid-cols-2">
          {items.map((automation, index) => (
            <article key={automation._id ?? automation.name} className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">#{index + 1}</p>
                  <h2 className="mt-1 text-xl font-semibold text-white">{automation.name}</h2>
                </div>
                <span className="rounded-full bg-primary/15 px-2 py-1 text-xs text-primary">{automation.runCount ?? 0} runs</span>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">{automationPreview(automation)}</p>
              <div className="mt-5 flex gap-2">
                {automation._id ? (
                  <Link className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground" href={`/automations/share/${automation._id}`}>
                    <Share2 className="h-4 w-4" />
                    View
                  </Link>
                ) : (
                  <Link className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground" href="/dashboard/automations">
                    <Copy className="h-4 w-4" />
                    Use template
                  </Link>
                )}
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}

export function SharedAutomation({ automation }: { automation: StoredAutomation }) {
  const normalized = normalizeAutomation(automation);
  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6 lg:px-10">
      <div className="mx-auto max-w-3xl">
        <Link className="text-sm font-medium text-primary" href="/automations/explore">Back to explore</Link>
        <section className="mt-6 rounded-lg border border-border bg-card p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.24em] text-primary">Shared automation</p>
              <h1 className="mt-3 text-4xl font-semibold text-white">{normalized.name}</h1>
              <p className="mt-2 text-muted-foreground">Public rule preview. Run history, account data, and P&L stay private.</p>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 text-sm text-muted-foreground">{normalized.status}</span>
          </div>
          <div className="mt-6 rounded-lg border border-border bg-background p-5 text-white">
            {automationPreview(normalized)}
          </div>
          <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            <Info label="Trigger" value={triggerSummary(normalized.trigger)} />
            <Info label="Daily limit" value={`${normalized.dailyOrderLimit} orders`} />
            <Info label="Max order" value={`$${normalized.maxOrderNotional}`} />
            <Info label="Run count" value={String(normalized.runCount ?? 0)} />
          </dl>
          <form className="mt-6" action="/dashboard/automations">
            <Button type="submit">
              <Copy className="h-4 w-4" />
              Fork this automation
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md border border-border bg-background p-3"><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-medium text-white">{value}</dd></div>;
}

function normalizeAutomation(automation: StoredAutomation): PublicAutomation {
  const storedConditions = automation.conditions as { logic?: "AND" | "OR"; items?: AutomationConfig["conditions"] };
  return {
    ...automation,
    conditions: Array.isArray(automation.conditions) ? automation.conditions : storedConditions.items ?? [],
    conditionLogic: automation.conditionLogic ?? storedConditions.logic ?? "AND",
  };
}
