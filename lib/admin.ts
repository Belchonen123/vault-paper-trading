import "server-only";

import { currentUser } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";

export function getAdminUserIds() {
  return (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export async function requireAdminUser() {
  const user = await currentUser().catch(() => null);
  const adminIds = getAdminUserIds();

  if (!user || !adminIds.includes(user.id)) {
    notFound();
  }

  return user;
}

export async function isAdminRequest() {
  const user = await currentUser().catch(() => null);
  return Boolean(user && getAdminUserIds().includes(user.id));
}
