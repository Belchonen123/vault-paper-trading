import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";

const TARGETS = ["/api/health", "/demo"];

export const runSyntheticMonitor = internalAction({
  args: {},
  handler: async (ctx) => {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
    if (!baseUrl) {
      return;
    }

    for (const target of TARGETS) {
      const started = Date.now();
      try {
        const response = await fetch(`${baseUrl}${target}`, { cache: "no-store" });
        const durationMs = Date.now() - started;
        await ctx.runMutation(internal.admin.recordSyntheticRun, {
          target,
          durationMs,
          statusCode: response.status,
          status: response.ok && durationMs < 2000 ? "ok" : "failed",
          error: response.ok ? undefined : `HTTP ${response.status}`,
        });
      } catch (error) {
        await ctx.runMutation(internal.admin.recordSyntheticRun, {
          target,
          durationMs: Date.now() - started,
          status: "failed",
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    const failureStreak = await ctx.runQuery(internal.admin.getSyntheticFailureStreak, {});
    if (failureStreak >= 3) {
      await sendPagerEmail("Vault synthetic monitor failed", "Three consecutive synthetic monitor checks failed.");
    }
  },
});

export const calculateDailyCosts = internalAction({
  args: {},
  handler: async (ctx) => {
    await ctx.runMutation(internal.admin.recordDailyCostSnapshot, {});
  },
});

async function sendPagerEmail(subject: string, body: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.OPERATOR_ALERT_EMAIL;
  if (!apiKey || !to) return;

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM_EMAIL ?? "Vault <onboarding@resend.dev>",
      to,
      subject,
      html: `<strong>${subject}</strong><p>${body}</p>`,
    }),
  });
}
