import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { BotAdminClient } from "@/components/bots/bot-admin-client";
import { getBotLabData } from "@/lib/bots/data";
import { requireAdminUser } from "@/lib/admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bot Admin | Vault",
  robots: { index: false, follow: false },
};

export default async function AdminBotsPage() {
  await requireAdminUser();
  const data = await getBotLabData();
  return (
    <main className="min-h-screen overflow-x-hidden bg-background px-4 pb-24 pt-5 text-foreground sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-5xl">
        <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-white" href="/admin">
          <ArrowLeft className="h-4 w-4" />
          Admin
        </Link>
        <h1 className="mt-6 text-4xl font-semibold text-white">Bot Lab controls</h1>
        <p className="mt-3 text-muted-foreground">Pause, resume, or reset bots. All changes are written to the Convex audit log.</p>
        <div className="mt-6">
          <BotAdminClient rows={data.rows as never} />
        </div>
      </div>
    </main>
  );
}
