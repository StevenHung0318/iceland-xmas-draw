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

import { Lights, Snow } from "@/components/atmosphere";

import "./globals.css";

export const metadata: Metadata = {
  title: "北歐之旅",
  description: "芬蘭與冰島的旅程、交換禮物、分帳與互動。",
  robots: { index: false, follow: false },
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
        <Lights />
        <Snow />
        {children}
      </body>
    </html>
  );
}
