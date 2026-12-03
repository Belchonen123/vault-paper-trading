"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { trackProductEvent } from "@/lib/observability/client-events";
import { cn } from "@/lib/utils";

export function LandingCta() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <div>
        <Link
          href="/demo"
          onClick={() => trackProductEvent("demo_started", { location: "landing_hero" })}
          className={cn(
            buttonVariants({ size: "lg" }),
            "h-12 rounded-md bg-primary px-7 text-base font-semibold text-primary-foreground shadow-[0_0_32px_rgba(0,200,5,0.24)] hover:bg-primary/90",
          )}
        >
          Try the demo
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <p className="mt-2 text-center text-xs text-muted-foreground">No sign-up required</p>
      </div>
      <Link
        href="/dashboard"
        onClick={() => trackProductEvent("demo_signup_clicked", { location: "landing_hero", target: "dashboard" })}
        className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-12 rounded-md bg-background px-7 text-base font-semibold")}
      >
        Open the live paper account
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
