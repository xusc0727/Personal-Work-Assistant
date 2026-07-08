import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "个人工作助手",
  description: "本地优先的个人工作记录与汇报生成工具",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
