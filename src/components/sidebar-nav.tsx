"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigation = [
  { href: "/dashboard", label: "首页看板" },
  { href: "/analysis", label: "反馈分析" },
  { href: "/high-priority", label: "高优先级问题" },
  { href: "/distribution", label: "问题分布" },
  { href: "/report", label: "复盘报告" },
  { href: "/review", label: "人工复核" },
  { href: "/prompt", label: "Prompt 迭代" },
] as const;

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <aside className="border-b border-slate-200 bg-slate-950 px-4 py-5 text-slate-100 md:min-h-screen md:w-64 md:border-b-0 md:border-r md:px-5 md:py-8">
      <div className="mb-5 px-2 md:mb-9">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-sky-400">
          FeedbackOps
        </p>
        <p className="mt-1 text-lg font-semibold tracking-tight">
          Copilot MVP
        </p>
      </div>

      <nav
        aria-label="主导航"
        className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0"
      >
        {navigation.map((item) => {
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`shrink-0 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-sky-500 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
