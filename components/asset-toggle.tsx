"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { parseAssetClass, type AssetClass } from "@/lib/assets";
import { cn } from "@/lib/utils";

type AssetToggleProps = {
  includeAll?: boolean;
  className?: string;
};

export function AssetToggle({ includeAll = false, className }: AssetToggleProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const options = useMemo(
    () => (includeAll ? ["all", "stocks", "crypto"] : ["stocks", "crypto"]) as AssetClass[],
    [includeAll],
  );
  const currentFromUrl = parseAssetClass(searchParams?.get("asset"));
  const [value, setValue] = useState<AssetClass>(currentFromUrl === "all" && !includeAll ? "stocks" : currentFromUrl);

  useEffect(() => {
    const localValue = parseAssetClass(window.localStorage.getItem("vault.assetClass"));
    const urlValue = parseAssetClass(searchParams?.get("asset"));
    const nextValue = searchParams?.has("asset") ? urlValue : localValue;

    setValue(nextValue === "all" && !includeAll ? "stocks" : nextValue);
  }, [includeAll, searchParams]);

  function select(nextValue: AssetClass) {
    setValue(nextValue);
    window.localStorage.setItem("vault.assetClass", nextValue);
    const params = new URLSearchParams(searchParams?.toString());
    params.set("asset", nextValue);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div
      className={cn("inline-grid h-11 grid-flow-col rounded-md border border-border bg-background p-1", className)}
      role="tablist"
      aria-label="Asset class"
    >
      {options.map((option) => (
        <button
          key={option}
          className={cn(
            "min-w-20 rounded px-3 text-sm font-medium capitalize transition active:scale-[0.97]",
            value === option ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white",
          )}
          type="button"
          role="tab"
          aria-selected={value === option}
          onClick={() => select(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
