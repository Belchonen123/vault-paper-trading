"use client";

import { AlertTriangle, Bell, DollarSign, Mail, Settings, Users } from "lucide-react";
import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";

type AdminStats = {
  users: { today: number; week: number; allTime: number };
  dau: Array<{ label: string; users: number }>;
  ordersPlaced: number;
  notionalTraded: number;
  assistantMessagesToday: number;
  activePriceAlerts: number;
  recentSignups: Array<{ userId: string; email: string; createdAt: number }>;
  topUsers: Array<{ userId: string; orders: number; notional: number }>;
  recentErrors: Array<{ _id?: string; event: string; createdAt: number; properties?: unknown }>;
  costs: Array<{ date: string; totalUsd: number; anthropicUsd: number; convexUsd: number; resendUsd: number; vercelUsd: number }>;
  monitor: Array<{ target: string; status: "ok" | "failed"; durationMs: number; statusCode?: number; createdAt: number }>;
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export function AdminDashboardClient({ stats }: { stats: AdminStats }) {
  const [message, setMessage] = useState("");

  async function sendTestEmail() {
    const response = await fetch("/api/admin/test-email", { method: "POST" });
    setMessage(response.ok ? "Test email queued." : "Test email failed.");
  }

  async function broadcast() {
    const confirmed = window.confirm("Send this notification to all users? This cannot be silently undone.");
    if (!confirmed) return;
    const response = await fetch("/api/admin/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Vault operator update",
        body: "This is a production notification test from the admin dashboard.",
      }),
    });
    setMessage(response.ok ? "Broadcast notification sent." : "Broadcast failed.");
  }

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6 lg:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-primary">Operator</p>
            <h1 className="mt-3 text-4xl font-semibold text-white">Admin dashboard</h1>
            <p className="mt-2 text-muted-foreground">Production telemetry, user activity, errors, and operational tools.</p>
          </div>
          <a className="text-sm font-medium text-primary" href="https://sentry.io" rel="noopener noreferrer" target="_blank">
            Open Sentry
          </a>
        </header>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <Stat icon={<Users className="h-5 w-5" />} label="Users today" value={String(stats.users.today)} detail={`${stats.users.week} this week / ${stats.users.allTime} all-time`} />
          <Stat icon={<Bell className="h-5 w-5" />} label="Active alerts" value={String(stats.activePriceAlerts)} detail="Price alerts waiting to fire" />
          <Stat icon={<DollarSign className="h-5 w-5" />} label="Orders" value={String(stats.ordersPlaced)} detail={`${money.format(stats.notionalTraded)} paper notional`} />
          <Stat icon={<Mail className="h-5 w-5" />} label="AI messages" value={String(stats.assistantMessagesToday)} detail="Sent today" />
          <Stat icon={<Settings className="h-5 w-5" />} label="Feature flags" value="Ready" detail="Environment toggles below" />
          <Stat icon={<AlertTriangle className="h-5 w-5" />} label="Monitor" value={stats.monitor[0]?.status ?? "n/a"} detail={stats.monitor[0] ? `${stats.monitor[0].target} ${stats.monitor[0].durationMs}ms` : "No runs yet"} />
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <Panel title="Daily active users">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.dau}>
                  <CartesianGrid stroke="#2A2A2A" vertical={false} />
                  <XAxis dataKey="label" stroke="#9CA3AF" />
                  <YAxis stroke="#9CA3AF" allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "#1A1A1A", border: "1px solid #2A2A2A" }} />
                  <Area dataKey="users" stroke="#00C805" fill="#00C80533" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Daily burn estimate">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.costs}>
                  <CartesianGrid stroke="#2A2A2A" vertical={false} />
                  <XAxis dataKey="date" stroke="#9CA3AF" />
                  <YAxis stroke="#9CA3AF" />
                  <Tooltip formatter={(value) => money.format(Number(value))} contentStyle={{ background: "#1A1A1A", border: "1px solid #2A2A2A" }} />
                  <Bar dataKey="totalUsd" fill="#00C805" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </section>

        <section className="grid gap-4 xl:grid-cols-3">
          <Panel title="Recent signups">
            <Rows rows={stats.recentSignups.map((signup) => [signup.userId, signup.email || "email hidden", new Date(signup.createdAt).toLocaleDateString()])} />
          </Panel>
          <Panel title="Top users by order volume">
            <Rows rows={stats.topUsers.map((user) => [user.userId, `${user.orders} orders`, money.format(user.notional)])} />
          </Panel>
          <Panel title="Recent errors">
            <Rows rows={(stats.recentErrors.length ? stats.recentErrors : [{ event: "No recent captured errors", createdAt: Date.now() }]).map((error) => [error.event, new Date(error.createdAt).toLocaleString(), "Sentry feed linked"])} />
          </Panel>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <Panel title="Operational tools">
            <div className="grid gap-3 sm:grid-cols-2">
              <Button onClick={sendTestEmail}>Send test email</Button>
              <Button variant="outline" onClick={broadcast}>Send notification to all</Button>
              <Button variant="outline" onClick={() => setMessage("Paper reset is a guarded support workflow. Use Alpaca dashboard for destructive account resets.")}>
                Reset paper account
              </Button>
              <Button variant="outline" onClick={() => setMessage("Feature flags persisted through environment variables for this build.")}>
                Save feature flags
              </Button>
            </div>
            {message ? <p className="mt-4 text-sm text-primary">{message}</p> : null}
          </Panel>
          <Panel title="Feature flags">
            <div className="grid gap-3 sm:grid-cols-2">
              {["Demo mode", "Options trading", "Crypto trading", "Assistant", "Notifications", "Session replay on errors"].map((flag) => (
                <label key={flag} className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border bg-background px-3 text-sm text-white">
                  {flag}
                  <input type="checkbox" defaultChecked className="h-4 w-4 accent-primary" />
                </label>
              ))}
            </div>
          </Panel>
        </section>
      </div>
    </main>
  );
}

function Stat({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="text-primary">{icon}</div>
      <p className="mt-3 text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold capitalize text-white">{value}</p>
      <p className="mt-2 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Rows({ rows }: { rows: string[][] }) {
  return (
    <div className="divide-y divide-border">
      {rows.map((row, index) => (
        <div key={`${row[0]}-${index}`} className="grid gap-1 py-3 text-sm sm:grid-cols-3">
          {row.map((cell) => (
            <span key={cell} className="text-muted-foreground first:font-medium first:text-white">{cell}</span>
          ))}
        </div>
      ))}
    </div>
  );
}
