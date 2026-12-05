"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Home, Menu, Search, User, X } from "lucide-react";

import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/profile", label: "Profile", icon: User },
];

/** Pages the dashboard header only shows on wider screens. */
const moreLinks = [
  { href: "/dashboard/orders", label: "Orders", detail: "Open and filled orders" },
  { href: "/dashboard/analytics", label: "Analytics", detail: "Returns, risk and allocation" },
  { href: "/dashboard/assistant", label: "Assistant", detail: "Ask about the portfolio" },
  { href: "/dashboard/briefing", label: "Briefing", detail: "Morning market summary" },
  { href: "/dashboard/backtest", label: "Backtest", detail: "Test a strategy on past prices" },
  { href: "/dashboard/automations", label: "Automations", detail: "If-then trading rules" },
  { href: "/dashboard/autopilot", label: "Autopilot", detail: "Eight methods on real SPY prices" },
  { href: "/lab", label: "Bot Lab", detail: "Simulated leaderboard demo" },
  { href: "/status", label: "Status", detail: "Service health" },
];

const demoMoreLinks = [
  { href: "/demo/orders", label: "Orders", detail: "Seeded order history" },
  { href: "/demo/analytics", label: "Analytics", detail: "Returns, risk and allocation" },
  { href: "/demo/assistant", label: "Assistant", detail: "Ask about the demo portfolio" },
  { href: "/dashboard", label: "Shared paper account", detail: "Leave the demo" },
];

export function MobileBottomNav() {
  const pathname = usePathname() ?? "";
  const [isHidden, setIsHidden] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const isPublicAuthRoute =
    pathname === "/" || pathname.startsWith("/sign-in") || pathname.startsWith("/sign-up");
  const isDemo = pathname === "/demo" || pathname.startsWith("/demo/");
  const links = isDemo ? demoMoreLinks : moreLinks;
  const items = isDemo ? [{ href: "/demo", label: "Home", icon: Home }, ...navItems.slice(1)] : navItems;
  const isMoreActive = links.some((link) => link.href !== "/dashboard" && pathname.startsWith(link.href));

  useEffect(() => {
    let lastScrollY = window.scrollY;

    function handleScroll() {
      const currentScrollY = window.scrollY;
      const delta = currentScrollY - lastScrollY;

      if (currentScrollY < 24) {
        setIsHidden(false);
      } else if (delta > 8) {
        setIsHidden(true);
      } else if (delta < -8) {
        setIsHidden(false);
      }

      lastScrollY = currentScrollY;
    }

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close the sheet when the page changes or Escape is pressed.
  useEffect(() => {
    setIsMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isMoreOpen) return;

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isMoreOpen]);

  if (isPublicAuthRoute) {
    return null;
  }

  return (
    <>
      {isMoreOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-black/60"
            onClick={() => setIsMoreOpen(false)}
          />
          <div
            id="mobile-more-menu"
            role="dialog"
            aria-modal="true"
            aria-label="More pages"
            className="safe-bottom absolute inset-x-0 bottom-14 max-h-[70vh] overflow-y-auto rounded-t-xl border-t border-border bg-card p-3"
          >
            <div className="flex items-center justify-between px-2 pb-2">
              <p className="text-sm font-semibold text-white">More</p>
              <button
                type="button"
                aria-label="Close menu"
                className="touch-hit inline-flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground transition hover:text-white"
                onClick={() => setIsMoreOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="grid grid-cols-2 gap-2">
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setIsMoreOpen(false)}
                    className={cn(
                      "block min-h-11 rounded-md border border-border bg-background px-3 py-2.5 transition active:scale-[0.98]",
                      pathname.startsWith(link.href) && link.href !== "/dashboard" ? "border-primary/50" : "",
                    )}
                  >
                    <span className="block text-sm font-semibold text-white">{link.label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{link.detail}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      <nav
        className={cn(
          "safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur transition-transform duration-200 md:hidden",
          isHidden && !isMoreOpen ? "translate-y-full" : "translate-y-0",
        )}
        aria-label="Mobile navigation"
      >
        <div className="grid h-14 grid-cols-5">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive =
              !isMoreActive &&
              (pathname === item.href ||
                (item.href !== "/dashboard" && item.href !== "/demo" && pathname.startsWith(item.href)));

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "touch-hit flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition active:scale-[0.97]",
                  isActive ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            ref={moreButtonRef}
            type="button"
            aria-expanded={isMoreOpen}
            aria-controls="mobile-more-menu"
            onClick={() => setIsMoreOpen((open) => !open)}
            className={cn(
              "touch-hit flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition active:scale-[0.97]",
              isMoreOpen || isMoreActive ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Menu className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
