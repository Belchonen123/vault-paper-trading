import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const now = new Date();

  return [
    "",
    "/dashboard",
    "/search",
    "/activity",
    "/profile",
    "/lab",
    "/lab/compare",
    "/lab/daily",
    "/lab/learnings",
    "/sign-in",
    "/sign-up",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: now,
    changeFrequency: path === "" ? "weekly" : "daily",
    priority: path === "" ? 1 : 0.7,
  }));
}
