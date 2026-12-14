import type { Metadata, Viewport } from "next";

import "@fontsource/noto-sans-tc/chinese-traditional-400.css";
import "@fontsource/noto-sans-tc/chinese-traditional-500.css";
import "@fontsource/noto-sans-tc/chinese-traditional-700.css";
import "@fontsource/noto-sans-tc/latin-400.css";
import "@fontsource/noto-sans-tc/latin-500.css";
import "@fontsource/noto-sans-tc/latin-700.css";
import "@fontsource/noto-serif-tc/chinese-traditional-600.css";
import "@fontsource/noto-serif-tc/chinese-traditional-700.css";
import "@fontsource/noto-serif-tc/latin-700.css";

import { AppRefresh } from "@/components/app-refresh";
import { Lights, Snow } from "@/components/atmosphere";
import { StandaloneViewport } from "@/components/standalone-viewport";

import "./globals.css";

export const metadata: Metadata = {
  applicationName: "Tripola",
  title: "Tripola",
  description: "芬蘭與冰島的旅程、交換禮物、分帳與互動。",
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    title: "Tripola",
    statusBarStyle: "black-translucent",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Tripola",
    siteName: "Tripola",
    description: "芬蘭與冰島的旅程、交換禮物、分帳與互動。",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f241c",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant">
      <body>
        <StandaloneViewport />
        <AppRefresh />
        <Lights />
        <Snow />
        {children}
      </body>
    </html>
  );
}
