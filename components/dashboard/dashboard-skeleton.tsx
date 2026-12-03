function SkeletonBlock({ className }: { className: string }) {
  return <div className={`skeleton-shimmer rounded-md ${className}`} />;
}

export function DashboardSkeleton() {
  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <section className="rounded-lg border border-border bg-card px-4 py-8 text-center sm:px-6 sm:py-10">
          <SkeletonBlock className="mx-auto h-12 w-64 sm:h-24 sm:w-96" />
          <SkeletonBlock className="mx-auto mt-5 h-6 w-56" />
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <div className="mb-4 flex gap-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonBlock key={index} className="h-8 w-14" />
            ))}
          </div>
          <SkeletonBlock className="h-[320px] w-full rounded-lg" />
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonBlock key={index} className="h-28 w-full" />
          ))}
        </section>

        <section className="rounded-lg border border-border bg-card p-5">
          <SkeletonBlock className="h-8 w-48" />
          <div className="mt-5 space-y-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <SkeletonBlock key={index} className="h-14 w-full" />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
