import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { MobileBottomNav } from "@/components/navigation/mobile-bottom-nav";
import { ObservabilityProvider } from "@/components/providers/observability-provider";
import { AppConvexProvider } from "@/components/providers/convex-provider";
import { ToastProvider } from "@/components/ui/toast-provider";
import { RealtimeProvider } from "@/lib/realtime/realtime-context";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Vault | Paper Trading With Live Market Data",
    template: "%s | Vault",
  },
  description:
    "Practice stock trading with live market data, Convex-backed watchlists, Alpaca paper trading, and zero financial risk.",
  applicationName: "Vault",
  keywords: ["paper trading", "stock trading", "Alpaca", "Convex", "Next.js"],
  openGraph: {
    type: "website",
    siteName: "Vault",
    title: "Vault",
    description: "Trade with conviction. Risk nothing.",
    images: [{ url: "/opengraph-image", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vault",
    description: "Trade with conviction. Risk nothing.",
    images: ["/opengraph-image"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${inter.variable}`}>
      <body>
        <ObservabilityProvider>
          <AppConvexProvider>
            <RealtimeProvider>
              {children}
              <MobileBottomNav />
              <ToastProvider />
              <Analytics />
              <SpeedInsights />
            </RealtimeProvider>
          </AppConvexProvider>
        </ObservabilityProvider>
      </body>
    </html>
  );
}
