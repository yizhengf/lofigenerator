import type { Metadata } from "next";

import "@/app/globals.css";
import "@/styles/create.css";
import "@/styles/settings.css";

export const metadata: Metadata = {
  title: "LoFi 视频工作台",
  description: "音频拼接、长视频输出与 YouTube 发布管理",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
