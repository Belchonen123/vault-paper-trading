import "server-only";

import { ConvexHttpClient } from "convex/browser";

import { api } from "@/convex/_generated/api";
import { getFallbackBotLabData } from "@/lib/bots/fallback-data";

export async function getBotLabData() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  const fallback = getFallbackBotLabData();
  if (!url) return fallback;
  try {
    const client = new ConvexHttpClient(url);
    let rows = await client.query(api.bots.listLeaderboard, {});
    if (!rows.length) {
      await client.mutation(api.bots.seedBotLab, {});
      rows = await client.query(api.bots.listLeaderboard, {});
    }
    const posts = await client.query(api.bots.listDailyPosts, {});
    return {
      startedAt: rows[0]?.bot.startedAt ?? fallback.startedAt,
      rows: rows.length ? rows.map((row) => ({
        ...row,
        stats: row.stats ?? fallback.rows.find((item) => item.bot.slug === row.bot.slug)?.stats ?? null,
      })) : fallback.rows,
      posts: posts.length ? posts : fallback.posts,
    };
  } catch {
    return fallback;
  }
}

export async function getBotDetailData(slug: string) {
  const fallbackLab = getFallbackBotLabData();
  const fallback = fallbackLab.rows.find((row) => row.bot.slug === slug) ?? fallbackLab.rows[0];
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) return fallbackDetail(fallback, fallbackLab.rows);
  try {
    const client = new ConvexHttpClient(url);
    const detail = await client.query(api.bots.getBotDetail, { slug });
    if (!detail) return fallbackDetail(fallback, fallbackLab.rows);
    const lab = await getBotLabData();
    const benchmark = lab.rows.find((row) => row.bot.slug === "buy-and-hold")?.snapshots ?? [];
    return { ...detail, benchmark };
  } catch {
    return fallbackDetail(fallback, fallbackLab.rows);
  }
}

function fallbackDetail(row: ReturnType<typeof getFallbackBotLabData>["rows"][number], rows: ReturnType<typeof getFallbackBotLabData>["rows"]) {
  return {
    bot: row.bot,
    stats: row.stats,
    positions: row.positions,
    orders: row.orders,
    snapshots: row.snapshots,
    backtests: row.backtests,
    runs: [],
    benchmark: rows.find((item) => item.bot.slug === "buy-and-hold")?.snapshots ?? row.snapshots,
  };
}
