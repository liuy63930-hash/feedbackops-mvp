import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DataImportInitializer } from "@/components/data-import-initializer";
import { SidebarNav } from "@/components/sidebar-nav";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "FeedbackOps Copilot",
    template: "%s | FeedbackOps Copilot",
  },
  description: "AI 辅助反馈分析与复核工作台",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <DataImportInitializer />
        <div className="min-h-screen md:flex">
          <SidebarNav />
          <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
