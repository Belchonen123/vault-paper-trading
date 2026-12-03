import { ImageResponse } from "next/og";

import { getFallbackBotLabData } from "@/lib/bots/fallback-data";

export const runtime = "edge";
export const alt = "Vault Bot Lab leaderboard";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const data = getFallbackBotLabData();
  const top = data.rows.slice(0, 3);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#0A0A0A", color: "white", display: "flex", flexDirection: "column", padding: 64, fontFamily: "Inter, Arial, sans-serif" }}>
        <div style={{ display: "flex", color: "#00C805", fontSize: 28, letterSpacing: 4 }}>VAULT BOT LAB</div>
        <div style={{ display: "flex", marginTop: 22, fontSize: 68, fontWeight: 700 }}>10 trading bots competing with paper money</div>
        <div style={{ marginTop: 36, display: "flex", gap: 20 }}>
          {top.map((row, index) => (
            <div key={row.bot.slug} style={{ flex: 1, border: "1px solid #2A2A2A", background: index === 0 ? "rgba(0,200,5,0.14)" : "#1A1A1A", borderRadius: 10, padding: 26, display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", color: "#9CA3AF", fontSize: 24 }}>#{index + 1}</div>
              <div style={{ display: "flex", marginTop: 10, fontSize: 34, fontWeight: 700 }}>{row.bot.name}</div>
              <div style={{ display: "flex", marginTop: 20, color: (row.stats?.totalReturn ?? 0) >= 0 ? "#00C805" : "#FF5000", fontSize: 40, fontWeight: 700 }}>
                {`${(row.stats?.totalReturn ?? 0) >= 0 ? "+" : ""}${((row.stats?.totalReturn ?? 0) * 100).toFixed(2)}%`}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: "auto", color: "#9CA3AF", fontSize: 24 }}>Educational research. Paper trading only. Past performance does not predict future results.</div>
      </div>
    ),
    size,
  );
}
