import { Activity } from "lucide-react";

import { PageTransition } from "@/components/navigation/page-transition";

export default function ActivityPage() {
  return (
    <PageTransition>
      <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
        <section className="mx-auto max-w-4xl rounded-lg border border-border bg-card p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Activity className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold text-white">No order activity yet</h1>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Paper orders will appear here as soon as the order workflow is connected.
          </p>
        </section>
      </main>
    </PageTransition>
  );
}
