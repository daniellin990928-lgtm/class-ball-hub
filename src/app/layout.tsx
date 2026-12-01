import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Noto_Sans_TC } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600", "700", "800"],
});

const notoSansTc = Noto_Sans_TC({
  subsets: ["latin"],
  variable: "--font-tc",
  weight: ["400", "500", "700"],
});

export const metadata: Metadata = {
  title: "班級康樂借球登記系統 | Class Ball Hub",
  description:
    "同學使用學號登記每週借球需求，康樂股長一鍵統計、預約考試用球排程，並定時推播到 LINE 班級群組。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant" className={`${plusJakarta.variable} ${notoSansTc.variable}`}>
      <body>{children}</body>
    </html>
  );
}
