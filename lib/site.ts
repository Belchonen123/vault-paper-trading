/** Where questions about Vault go. Shown on the landing page footer. */
export const CONTACT_EMAIL = "belchonen18@gmail.com";

export const GITHUB_URL =
  process.env.NEXT_PUBLIC_GITHUB_REPO_URL || "https://github.com/Belchonen123/vault-paper-trading";

/**
 * Public address of the site, used for social preview tags, robots.txt and the
 * sitemap. A localhost value left in production settings is ignored so shared
 * links never point at a developer's machine.
 */
export function getSiteUrl(env: Record<string, string | undefined> = process.env): string {
  const configured = env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  const isLocal = !configured || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(configured);

  if (configured && !(isLocal && env.NODE_ENV === "production")) {
    return configured;
  }

  const hostDomain = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (hostDomain) {
    return `https://${hostDomain}`;
  }

  return configured || "http://localhost:3000";
}
