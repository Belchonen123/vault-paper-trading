"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, CalendarClock, Mail, Send, Volume2 } from "lucide-react";
import { useMutation, useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast-provider";
import { cn } from "@/lib/utils";

const userId = "demo-user";

const alertTypeOptions = [
  { value: "price_alert", label: "Price alerts", body: "Above, below, and day-move alerts." },
  { value: "order_fill", label: "Order fills", body: "Buy and sell fills from Alpaca." },
  { value: "milestone", label: "Portfolio milestones", body: "Equity milestones and performance records." },
];

export function NotificationPreferencesClient() {
  const preferences = useQuery(api.notifications.getPreferences, { userId });
  const briefingPreferences = useQuery(api.briefings.getPreferences, { userId });
  const updatePreferences = useMutation(api.notifications.updatePreferences);
  const updateBriefingPreferences = useMutation(api.briefings.updatePreferences);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [emailAddress, setEmailAddress] = useState("");
  const [alertTypes, setAlertTypes] = useState<string[]>(["price_alert", "order_fill", "milestone"]);
  const [briefingEnabled, setBriefingEnabled] = useState(true);
  const [briefingDeliveryTime, setBriefingDeliveryTime] = useState("07:00");
  const [briefingChannels, setBriefingChannels] = useState<string[]>(["app"]);
  const [briefingVoice, setBriefingVoice] = useState("browser");
  const [briefingSmartTriggers, setBriefingSmartTriggers] = useState<string[]>(["major_market_move", "earnings", "fed", "economic_release"]);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const loaded = useMemo(() => Boolean(preferences), [preferences]);

  useEffect(() => {
    if (!preferences) return;
    setEmailEnabled(preferences.emailEnabled);
    setPushEnabled(preferences.pushEnabled);
    setEmailAddress(preferences.emailAddress ?? "");
    setAlertTypes(preferences.alertTypes.length ? preferences.alertTypes : ["price_alert", "order_fill", "milestone"]);
  }, [preferences]);

  useEffect(() => {
    if (!briefingPreferences) return;
    setBriefingEnabled(briefingPreferences.enabled);
    setBriefingDeliveryTime(briefingPreferences.deliveryTime);
    setBriefingChannels(briefingPreferences.channels.length ? briefingPreferences.channels : ["app"]);
    setBriefingVoice(briefingPreferences.voice ?? "browser");
    setBriefingSmartTriggers(briefingPreferences.smartTriggers ?? ["major_market_move", "earnings", "fed", "economic_release"]);
  }, [briefingPreferences]);

  async function save() {
    setIsSaving(true);
    try {
      await updatePreferences({
        userId,
        emailEnabled,
        pushEnabled,
        emailAddress: emailAddress.trim(),
        alertTypes,
      });
      await updateBriefingPreferences({
        userId,
        enabled: briefingEnabled,
        deliveryTime: briefingDeliveryTime,
        channels: briefingChannels,
        emailAddress: emailAddress.trim(),
        voice: briefingVoice,
        smartTriggers: briefingSmartTriggers,
      });
      showToast("Preferences saved", "Notification settings updated.");
    } finally {
      setIsSaving(false);
    }
  }

  async function sendTestEmail() {
    setIsTesting(true);
    try {
      await save();
      const response = await fetch("/api/notifications/test-email", { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        showToast("Test email failed", data.message ?? "Check Resend configuration.");
        return;
      }
      showToast("Test email sent", "Check your inbox for the Vault notification.");
    } finally {
      setIsTesting(false);
    }
  }

  function toggleAlertType(value: string) {
    setAlertTypes((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    );
  }

  function toggleBriefingChannel(value: string) {
    setBriefingChannels((current) => {
      const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
      return next.length ? next : ["app"];
    });
  }

  function toggleSmartTrigger(value: string) {
    setBriefingSmartTriggers((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    );
  }

  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-3xl">
        <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-white" href="/profile">
          <ArrowLeft className="h-4 w-4" />
          Profile
        </Link>

        <section className="mt-6 rounded-lg border border-border bg-card">
          <header className="border-b border-border p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Bell className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-2xl font-semibold text-white">Notification preferences</h1>
            <p className="mt-2 text-muted-foreground">
              Choose what Vault should notify you about in-app and by email.
            </p>
          </header>

          {!loaded ? (
            <div className="space-y-4 p-6">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-md bg-white/10" />
              ))}
            </div>
          ) : (
            <div className="space-y-6 p-6">
              <ToggleRow
                icon={<Mail className="h-4 w-4" />}
                title="Email notifications"
                body="Send selected notification types to your inbox."
                checked={emailEnabled}
                onChange={setEmailEnabled}
              />

              <label className="block">
                <span className="text-sm text-muted-foreground">Email address</span>
                <input
                  className="mt-2 h-12 w-full rounded-md border border-border bg-background px-3 text-white outline-none ring-ring transition placeholder:text-muted-foreground focus:ring-2"
                  type="email"
                  placeholder="you@example.com"
                  value={emailAddress}
                  onChange={(event) => setEmailAddress(event.target.value)}
                />
              </label>

              <ToggleRow
                icon={<Bell className="h-4 w-4" />}
                title="Browser push"
                body="Reserved for the Web Push upgrade. In-app notifications stay on."
                checked={pushEnabled}
                onChange={setPushEnabled}
              />

              <div>
                <h2 className="font-semibold text-white">Alert types</h2>
                <div className="mt-3 space-y-3">
                  {alertTypeOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={cn(
                        "flex min-h-16 w-full items-center justify-between gap-4 rounded-lg border p-4 text-left transition active:scale-[0.99]",
                        alertTypes.includes(option.value) ? "border-primary/40 bg-primary/10" : "border-border bg-background",
                      )}
                      onClick={() => toggleAlertType(option.value)}
                    >
                      <span>
                        <span className="block font-medium text-white">{option.label}</span>
                        <span className="mt-1 block text-sm text-muted-foreground">{option.body}</span>
                      </span>
                      <span
                        className={cn(
                          "h-6 w-11 rounded-full p-1 transition",
                          alertTypes.includes(option.value) ? "bg-primary" : "bg-white/15",
                        )}
                      >
                        <span
                          className={cn(
                            "block h-4 w-4 rounded-full bg-white transition",
                            alertTypes.includes(option.value) ? "translate-x-5" : "translate-x-0",
                          )}
                        />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background p-4">
                <ToggleRow
                  icon={<CalendarClock className="h-4 w-4" />}
                  title="Daily AI briefing"
                  body="A personalized market digest generated before the open from your positions and watchlists."
                  checked={briefingEnabled}
                  onChange={setBriefingEnabled}
                />

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-sm text-muted-foreground">Delivery time</span>
                    <select
                      className="mt-2 h-12 w-full rounded-md border border-border bg-card px-3 text-white outline-none ring-ring transition focus:ring-2"
                      value={briefingDeliveryTime}
                      onChange={(event) => setBriefingDeliveryTime(event.target.value)}
                    >
                      {["05:00", "06:00", "07:00", "08:00", "09:00"].map((time) => (
                        <option key={time} value={time}>{time} ET</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-sm text-muted-foreground">Listening voice</span>
                    <select
                      className="mt-2 h-12 w-full rounded-md border border-border bg-card px-3 text-white outline-none ring-ring transition focus:ring-2"
                      value={briefingVoice}
                      onChange={(event) => setBriefingVoice(event.target.value)}
                    >
                      <option value="browser">Browser speech</option>
                      <option value="elevenlabs">ElevenLabs when configured</option>
                    </select>
                  </label>
                </div>

                <div className="mt-4">
                  <h3 className="text-sm font-medium text-white">Delivery channels</h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {["app", "email"].map((channel) => (
                      <button
                        key={channel}
                        type="button"
                        className={cn(
                          "min-h-11 rounded-md border px-3 text-sm capitalize transition active:scale-[0.97]",
                          briefingChannels.includes(channel) ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground",
                        )}
                        onClick={() => toggleBriefingChannel(channel)}
                      >
                        {channel}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <h3 className="text-sm font-medium text-white">Smart triggers</h3>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {[
                      ["major_market_move", "Major market move"],
                      ["earnings", "Earnings in 24h"],
                      ["fed", "Fed announcement"],
                      ["economic_release", "Economic release"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={cn(
                          "flex min-h-11 items-center justify-between rounded-md border px-3 text-sm transition active:scale-[0.97]",
                          briefingSmartTriggers.includes(value) ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground",
                        )}
                        onClick={() => toggleSmartTrigger(value)}
                      >
                        {label}
                        <Volume2 className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Button className="h-12" type="button" disabled={isSaving} onClick={() => void save()}>
                  {isSaving ? "Saving..." : "Save preferences"}
                </Button>
                <Button className="h-12" type="button" variant="outline" disabled={isTesting} onClick={() => void sendTestEmail()}>
                  <Send className="h-4 w-4" />
                  {isTesting ? "Sending..." : "Test email"}
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function ToggleRow({
  icon,
  title,
  body,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-background p-4">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
          {icon}
        </div>
        <div>
          <h3 className="font-medium text-white">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{body}</p>
        </div>
      </div>
      <button
        type="button"
        className={cn("h-7 w-12 rounded-full p-1 transition", checked ? "bg-primary" : "bg-white/15")}
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
      >
        <span className={cn("block h-5 w-5 rounded-full bg-white transition", checked ? "translate-x-5" : "translate-x-0")} />
      </button>
    </div>
  );
}
