"use client";

import { useEffect, useState } from "react";
import {
  getDistributionSnapshot,
  type DistributionSnapshot,
} from "@/data/queries/distribution-query";
import { CategoryDonutChart } from "./category-donut-chart";
import { WeeklyTrendChart } from "./weekly-trend-chart";

const emptySnapshot: DistributionSnapshot = {
  total: 0,
  categoryStats: [],
  dates: [],
  trendSeries: [],
  topIssues: [],
  changeExplanation: "当前暂无已保存的分析数据，完成反馈分析后将自动生成问题变化说明。",
};

const rankStyles = [
  "bg-red-100 text-red-600 ring-red-200",
  "bg-orange-100 text-orange-600 ring-orange-200",
  "bg-amber-100 text-amber-700 ring-amber-200",
  "bg-yellow-50 text-yellow-700 ring-yellow-200",
  "bg-blue-100 text-blue-600 ring-blue-200",
] as const;

export function DistributionWorkspace() {
  const [snapshot, setSnapshot] = useState(emptySnapshot);

  useEffect(() => {
    const refresh = () => setSnapshot(getDistributionSnapshot());
    refresh();
    const deferredRefresh = window.setTimeout(refresh, 0);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(deferredRefresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  return (
    <section className="relative left-1/2 w-[calc(100vw-2.5rem)] -translate-x-1/2 md:w-[calc(100vw-19rem)] md:max-w-[1500px]">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
          问题分布
        </h1>
        <p className="mt-2 text-base font-medium text-slate-500 sm:text-lg">
          多维度分析问题分布和变化趋势
        </p>
      </header>

      <div className="mt-10 grid gap-5 xl:grid-cols-[1.08fr_1.24fr_0.88fr]">
        <article className="min-h-[430px] rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <CategoryDonutChart data={snapshot.categoryStats} total={snapshot.total} />
        </article>

        <article className="min-h-[430px] rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <WeeklyTrendChart dates={snapshot.dates} series={snapshot.trendSeries} />
        </article>

        <article className="min-h-[430px] rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <h2 className="text-lg font-semibold text-slate-950">高频问题 TOP5</h2>
          <ol className="mt-6 space-y-5">
            {snapshot.topIssues.map((issue, index) => (
              <li key={`${issue.category}-${issue.label}`} className="flex items-start gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ring-1 ${rankStyles[index]}`}
                >
                  {index + 1}
                </span>
                <p
                  className={`pt-1 text-sm leading-6 text-slate-700 ${
                    index < 3 ? "font-semibold" : "font-medium"
                  }`}
                >
                  {issue.label}（{issue.count}条）
                </p>
              </li>
            ))}
          </ol>
        </article>
      </div>

      <article className="mt-5 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
        <h2 className="text-lg font-semibold text-slate-950">问题变化说明</h2>
        <p className="mt-3 text-sm font-medium leading-7 text-slate-500">
          {snapshot.changeExplanation}
        </p>
      </article>
    </section>
  );
}
