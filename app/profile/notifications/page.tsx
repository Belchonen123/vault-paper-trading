import type { Metadata } from "next";

import { PageTransition } from "@/components/navigation/page-transition";
import { NotificationPreferencesClient } from "@/components/notifications/notification-preferences-client";

export const metadata: Metadata = {
  title: "Notification Preferences | Vault",
};

export default function NotificationPreferencesPage() {
  return (
    <PageTransition>
      <NotificationPreferencesClient />
    </PageTransition>
  );
}
