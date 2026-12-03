"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bell, CheckCheck, CircleDollarSign, Trophy, Trash2 } from "lucide-react";
import { useMutation, useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const userId = "demo-user";

export function NotificationCenter() {
  const router = useRouter();
  const notifications = useQuery(api.notifications.listNotifications, { userId, limit: 50 });
  const unreadCount = useQuery(api.notifications.unreadCount, { userId });
  const markRead = useMutation(api.notifications.markNotificationRead);
  const markAllRead = useMutation(api.notifications.markAllNotificationsRead);
  const clearAll = useMutation(api.notifications.clearNotifications);
  const [isOpen, setIsOpen] = useState(false);
  const items = useMemo(() => (notifications ?? []) as Doc<"notifications">[], [notifications]);

  async function openNotification(notification: Doc<"notifications">) {
    await markRead({ notificationId: notification._id });
    setIsOpen(false);
    if (notification.link) {
      router.push(notification.link);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        className="relative flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition hover:text-white active:scale-[0.97]"
        onClick={() => setIsOpen((current) => !current)}
        aria-label="Open notifications"
      >
        <Bell className="h-5 w-5" />
        {(unreadCount ?? 0) > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground">
            {Math.min(unreadCount ?? 0, 99)}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <>
          <div className="fixed inset-0 z-40 bg-black/70 md:hidden" onClick={() => setIsOpen(false)} />
          <section className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] rounded-t-lg border border-border bg-card md:absolute md:inset-auto md:right-0 md:top-12 md:w-96 md:rounded-lg md:shadow-2xl">
            <header className="flex items-center justify-between gap-3 border-b border-border p-4">
              <div>
                <h2 className="font-semibold text-white">Notifications</h2>
                <p className="text-xs text-muted-foreground">{unreadCount ?? 0} unread</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-white/5 hover:text-white"
                  onClick={() => void markAllRead({ userId })}
                  aria-label="Mark all as read"
                >
                  <CheckCheck className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-white/5 hover:text-[#FF5000]"
                  onClick={() => {
                    if (window.confirm("Clear all notifications?")) {
                      void clearAll({ userId });
                    }
                  }}
                  aria-label="Clear all"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </header>

            {!notifications ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="h-16 animate-pulse rounded-md bg-white/10" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="flex min-h-72 flex-col items-center justify-center px-6 py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Bell className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-semibold text-white">No notifications yet</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Set price alerts on stocks to get notified.
                </p>
                <Button className="mt-5" type="button" onClick={() => router.push("/search")}>
                  Search stocks
                </Button>
              </div>
            ) : (
              <div className="max-h-[70dvh] divide-y divide-border overflow-y-auto">
                {items.map((notification) => {
                  const Icon = getIcon(notification.type);

                  return (
                    <button
                      key={notification._id}
                      type="button"
                      className="flex w-full touch-pan-y items-start gap-3 p-4 text-left transition hover:bg-white/[0.04] active:translate-x-[-8px]"
                      onClick={() => void openNotification(notification)}
                    >
                      <div className={cn("mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full", getIconClass(notification.type))}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {!notification.read ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
                          <h3 className="truncate font-medium text-white">{notification.title}</h3>
                        </div>
                        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{notification.body}</p>
                        <p className="mt-2 text-xs text-muted-foreground">{formatRelative(notification.createdAt)}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

function getIcon(type: string) {
  if (type === "order_fill") return CircleDollarSign;
  if (type === "milestone") return Trophy;
  return AlertTriangle;
}

function getIconClass(type: string) {
  if (type === "order_fill") return "bg-primary/10 text-primary";
  if (type === "milestone") return "bg-[#FFB020]/10 text-[#FFB020]";
  return "bg-[#60A5FA]/10 text-[#60A5FA]";
}

function formatRelative(timestamp: number) {
  const diff = Date.now() - timestamp;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return "Just now";
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < 2 * day) return "Yesterday";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: new Date(timestamp).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  }).format(new Date(timestamp));
}
