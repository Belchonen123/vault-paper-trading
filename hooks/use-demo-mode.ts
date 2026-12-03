"use client";

import { usePathname } from "next/navigation";

export function useDemoMode() {
  const pathname = usePathname() ?? "";
  return pathname === "/demo" || pathname.startsWith("/demo/");
}
