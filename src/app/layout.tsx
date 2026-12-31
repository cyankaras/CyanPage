import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "CyanPage | 网页导航",
  description: "收集常用网站、工具与灵感的个人导航站。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
        <Script src="https://stat.yils.blog/script.js" data-website-id="f89974be-ac13-4c4d-b88a-071fc951686c" strategy="afterInteractive" />
      </body>
    </html>
  );
}
