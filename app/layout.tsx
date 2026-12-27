import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Mapping · 思维导图式分叉对话工作台",
  description:
    "基于 DeepSeek 的分叉对话思维导图工作台，支持画布全局探索、划词继续讨论与原文双向回跳。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning className="h-[100dvh] overflow-hidden">
      <body className="h-[100dvh] overflow-hidden bg-canvas text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
