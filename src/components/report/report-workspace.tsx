"use client";

import { useEffect, useState } from "react";
import { getReportSnapshot, type ReportSnapshot } from "@/data/queries/report-query";

const emptyReport: ReportSnapshot = {
  periodStart: "--",
  periodEnd: "--",
  totalFeedback: 0,
  coreInsight: "正在读取分析数据…",
  topIssues: [],
  rdFollowUps: [],
};

const rankStyles = [
  "bg-red-500 text-white",
  "bg-red-100 text-red-500",
  "bg-rose-50 text-rose-400",
] as const;

function NumberedSuggestion({
  rank,
  children,
}: {
  rank: number;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="pt-0.5 text-sm font-bold text-blue-600">{rank}.</span>
      <p className="text-sm font-medium leading-7 text-slate-600">{children}</p>
    </li>
  );
}

export function ReportWorkspace() {
  const [report, setReport] = useState<ReportSnapshot>(emptyReport);

  useEffect(() => {
    const refresh = () => setReport(getReportSnapshot());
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
          复盘报告
        </h1>
        <p className="mt-2 max-w-6xl text-base font-semibold leading-7 text-slate-500 sm:text-lg">
          基于本周全部反馈的AI分析结果，统计问题分布，识别高频问题，并生成产品优化建议与知识库沉淀建议
        </p>
        <p className="mt-4 text-sm font-semibold text-slate-500 sm:text-base">
          本报告基于当前周期（{report.periodStart} 至 {report.periodEnd}）共
          {report.totalFeedback.toLocaleString("zh-CN")}条反馈生成
        </p>
      </header>

      <article className="relative mt-5 overflow-hidden rounded-2xl border border-blue-200 bg-white px-6 py-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)] sm:pr-36">
        <div className="absolute right-8 top-1/2 hidden h-20 w-24 -translate-y-1/2 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 sm:flex">
          <span className="text-4xl" aria-hidden="true">✉</span>
        </div>
        <h2 className="text-lg font-bold text-blue-600">本周核心结论</h2>
        <p className="mt-2 max-w-5xl text-sm font-semibold leading-7 text-slate-700">
          {report.coreInsight}
        </p>
      </article>

      <div className="mt-6 grid gap-5 xl:grid-cols-[0.94fr_1fr_1.1fr]">
        <article className="min-h-[300px] rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <h2 className="text-xl font-bold text-slate-950">本周高频问题 TOP3</h2>
          <ol className="mt-7 space-y-5">
            {report.topIssues.map((item, index) => (
              <li key={item.rank} className="grid grid-cols-[auto_1fr_auto] items-start gap-3">
                <span
                  className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded text-xs font-bold ${rankStyles[index]}`}
                >
                  {item.rank}
                </span>
                <div>
                  <p className="text-sm font-semibold leading-6 text-slate-700">{item.issue}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{item.count}条</p>
                </div>
                <p className="whitespace-nowrap pt-1 text-xs font-semibold text-slate-500">
                  占比 {item.percentage}%{" "}
                  <span className={item.weeklyChange !== null && item.weeklyChange < 0 ? "text-rose-500" : "text-emerald-600"}>
                    {item.weeklyChange === null
                      ? "本周期新增"
                      : `${item.weeklyChange >= 0 ? "↑" : "↓"} ${Math.abs(item.weeklyChange)}%`}
                  </span>
                </p>
              </li>
            ))}
          </ol>
        </article>

        <article className="min-h-[300px] rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <h2 className="text-xl font-bold text-slate-950">FAQ/教程沉淀建议</h2>
          <ol className="mt-7 space-y-5">
            {report.topIssues.map((item) => (
              <NumberedSuggestion key={item.rank} rank={item.rank}>
                {item.faqSuggestion}
              </NumberedSuggestion>
            ))}
          </ol>
        </article>

        <article className="min-h-[300px] rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <h2 className="text-xl font-bold text-slate-950">产品优化建议</h2>
          <ol className="mt-7 space-y-4">
            {report.topIssues.map((item) => (
              <NumberedSuggestion key={item.rank} rank={item.rank}>
                {item.productSuggestion}
              </NumberedSuggestion>
            ))}
          </ol>
        </article>
      </div>

      <section className="mt-6 max-w-2xl">
        <h2 className="mb-3 text-xl font-bold text-slate-950">产研待跟进清单</h2>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <table className="w-full border-collapse text-left">
            <thead className="bg-slate-50 text-sm font-semibold text-slate-500">
              <tr>
                <th className="px-6 py-4">问题类型</th>
                <th className="px-6 py-4 text-center">待处理数</th>
                <th className="px-6 py-4 text-center">占比</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.rdFollowUps.map((item) => (
                <tr key={item.category} className="text-sm font-medium text-slate-700">
                  <td className="px-6 py-4">{item.category}</td>
                  <td className="px-6 py-4 text-center font-semibold">{item.pendingCount}</td>
                  <td className="px-6 py-4 text-center font-semibold text-slate-500">
                    {item.percentage}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
