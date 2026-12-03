import { User } from "lucide-react";
import Link from "next/link";

import { PageTransition } from "@/components/navigation/page-transition";
import { buttonVariants } from "@/components/ui/button";

export default function ProfilePage() {
  return (
    <PageTransition>
      <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
        <section className="mx-auto max-w-4xl rounded-lg border border-border bg-card p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <User className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold text-white">Profile</h1>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Account controls, risk settings, and brokerage connection status will live here.
          </p>
          <Link className={buttonVariants({ variant: "default", className: "mt-6" })} href="/profile/notifications">
            Notification preferences
          </Link>
        </section>
      </main>
    </PageTransition>
  );
}
