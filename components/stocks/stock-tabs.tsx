import Link from "next/link";

import { cn } from "@/lib/utils";

export function StockTabs({
  symbol,
  active,
}: {
  symbol: string;
  active: "overview" | "options" | "news";
}) {
  const tabs = [
    { id: "overview", label: "Overview", href: `/stocks/${symbol}` },
    { id: "options", label: "Options", href: `/stocks/${symbol}/options` },
    { id: "news", label: "News", href: `/stocks/${symbol}/news` },
  ] as const;

  return (
    <nav className="mb-5 flex gap-2 overflow-x-auto border-b border-border pb-2" aria-label="Stock sections">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          className={cn(
            "min-h-11 rounded-md px-4 py-2 text-sm font-medium transition active:scale-[0.97]",
            active === tab.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card hover:text-white",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
