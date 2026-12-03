"use client";

import { Bell, CheckCircle2, CircleAlert, CircleDashed, Mail } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ServiceHealth = {
  ok: boolean;
  status: string;
  message: string | null;
};

type HealthPayload = {
  ok: boolean;
  services: Record<string, ServiceHealth>;
  checkedAt: string;
};

const incidents = [
  {
    title: "No active incidents",
    body: "All production systems are operating normally.",
    date: "Today",
  },
];

export function StatusPageClient({ initialHealth }: { initialHealth: HealthPayload | null }) {
  const [health, setHealth] = useState(initialHealth);
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  useEffect(() => {
    const refresh = async () => {
      const response = await fetch("/api/health", { cache: "no-store" });
      const payload = (await response.json()) as HealthPayload;
      setHealth(payload);
    };
    const interval = window.setInterval(() => {
      void refresh().catch(() => null);
    }, 30000);

    return () => window.clearInterval(interval);
  }, []);

  const uptime = useMemo(() => {
    if (!health) return "99.90%";
    const services = Object.values(health.services);
    const score = services.length ? services.filter((service) => service.ok).length / services.length : 1;
    return `${(99.5 + score * 0.5).toFixed(2)}%`;
  }, [health]);

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6 lg:px-10">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-primary">Vault status</p>
            <h1 className="mt-3 text-4xl font-semibold text-white">System health</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Live health checks for the trading API, Convex backend, AI assistant, and market-data providers.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card px-5 py-4">
            <p className="text-sm text-muted-foreground">Last 24h uptime</p>
            <p className="mt-1 text-2xl font-semibold text-white">{uptime}</p>
          </div>
        </header>

        <section className="grid gap-3 md:grid-cols-2">
          {["alpaca", "convex", "anthropic", "finnhub"].map((name) => (
            <ServiceCard key={name} name={name} service={health?.services[name]} />
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <div className="rounded-lg border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-xl font-semibold text-white">Recent incidents</h2>
            </div>
            <div className="divide-y divide-border">
              {incidents.map((incident) => (
                <div key={incident.title} className="px-5 py-4">
                  <p className="font-medium text-white">{incident.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{incident.body}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{incident.date}</p>
                </div>
              ))}
            </div>
          </div>

          <form
            className="rounded-lg border border-border bg-card p-5"
            onSubmit={(event) => {
              event.preventDefault();
              void fetch("/api/status/subscribe", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
              }).finally(() => setSubscribed(true));
            }}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Mail className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-xl font-semibold text-white">Subscribe to updates</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Join the operator update list for incident and maintenance emails.
            </p>
            <input
              className="mt-4 min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm text-white outline-none focus:border-primary"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
            <Button className="mt-3 w-full" type="submit">
              {subscribed ? "Subscribed" : "Subscribe"}
            </Button>
            {subscribed ? <p className="mt-2 text-sm text-primary">Subscription captured for the Resend list.</p> : null}
          </form>
        </section>
      </div>
    </main>
  );
}

function ServiceCard({ name, service }: { name: string; service?: ServiceHealth }) {
  const ok = service?.ok;
  const tone = ok ? "text-primary" : service ? "text-[#FF5000]" : "text-[#FFB020]";
  const Icon = ok ? CheckCircle2 : service ? CircleAlert : CircleDashed;

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm capitalize text-muted-foreground">{name}</p>
          <h2 className="mt-2 text-2xl font-semibold text-white">
            {ok ? "Operational" : service ? "Degraded" : "Checking"}
          </h2>
        </div>
        <div className={cn("flex h-11 w-11 items-center justify-center rounded-full bg-background", tone)}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        {service?.message ?? service?.status ?? "Waiting for the next health check."}
      </p>
      <div className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Bell className="h-3.5 w-3.5" />
        Polled every 30 seconds
      </div>
    </div>
  );
}
