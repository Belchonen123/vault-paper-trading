import { ImageResponse } from "@vercel/og";

export const runtime = "edge";
export const alt = "Vault - Trade with conviction. Risk nothing.";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#0A0A0A",
          color: "#FFFFFF",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 72,
          fontFamily: "Inter, Arial, sans-serif",
        }}
      >
        <div style={{ color: "#00C805", fontSize: 28, letterSpacing: 8 }}>
          PAPER TRADING PLATFORM
        </div>
        <div style={{ fontSize: 132, fontWeight: 800, marginTop: 28 }}>Vault</div>
        <div style={{ color: "#D1D5DB", fontSize: 44, marginTop: 20 }}>
          Trade with conviction. Risk nothing.
        </div>
      </div>
    ),
    size,
  );
}
