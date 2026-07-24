"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { requestFeedbackAnalysis } from "@/data/analysis/request-feedback-analysis";
import { saveLastBatchAnalysisIds } from "@/data/analysis/last-batch-analysis";
import type { DashboardReportStats } from "@/prompts/dashboard-report-prompt";
import {
  getDashboardSnapshot,
  type DashboardSnapshot,
} from "@/data/queries/dashboard-query";
import {
  saveAnalysis,
  saveFeedback,
} from "@/data/repositories/feedbackops-repository";
import type { Analysis, Category, Feedback } from "@/types/feedbackops";
import { DashboardDonutChart } from "./dashboard-donut-chart";

const exampleFeedback =
  "平台部署下小程序就用了3000积分；上线之后还需要积分，没有积分打不开；部署多次失败。";

const batchExampleFeedback = `部署小程序的时候遇到了问题。

已经消耗3000积分，但是上线之后还需要积分才能继续使用。
尝试重新部署多次仍然失败。

---

调用 API 的时候一直返回500错误。

昨天还能正常使用，今天突然全部失败。`;

const emptyDashboardSnapshot: DashboardSnapshot = {
  feedbackCount: 0,
  analysisCount: 0,
  badCaseCount: 0,
  reviewCount: 0,
  reviewAccuracy: null,
  highPriorityCount: 0,
  categoryStats: [],
  highPriorityAnalyses: [],
};

const categoryColors: Record<Category, string> = {
  "工作流/节点配置": "#4f86ed",
  "API/外部调用": "#7c6ee6",
  "知识库/RAG": "#55bec4",
  "代码/参数": "#f5b544",
  "插件/工具": "#e98b55",
  "发布部署/访问": "#79ad38",
  "计费/积分": "#f2762c",
  "模板/新手引导": "#df6ca7",
  "平台稳定性/服务体验": "#8b9bab",
  待确认分类: "#94a3b8",
};

export interface DashboardChartDatum {
  name: Category;
  value: number;
  percentage: number;
  color: string;
}

type AnalysisState = "empty" | "loading" | "ready";
type AnalysisMode = "single" | "batch";

interface BatchAnalysisOverview {
  analyzed: number;
  submitted: number;
  failed: number;
  pendingReview: number;
  highPriority: number;
}

interface DashboardReportInsight {
  summary: string;
  causeAnalysis: string;
  suggestions: string;
}

interface DashboardReportInsightState {
  statsKey: string;
  insight: DashboardReportInsight;
}

function CardTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-lg font-bold text-slate-950">{children}</h2>;
}

function buildReportFallback(stats: DashboardReportStats): DashboardReportInsight {
  if (stats.analyzedTotal === 0) {
    return {
      summary: "当前暂无已完成的反馈分析，暂时无法生成问题总结。",
      causeAnalysis: "完成反馈分析后，将基于高频问题进一步识别可能原因、涉及模块和用户影响。",
      suggestions: "建议先完成反馈分析，再针对统计结果制定优化动作。",
    };
  }

  const topCategories = stats.top3.map((item) => item.category).join("、");
  return {
    summary: `当前已完成${stats.analyzedTotal}条反馈分析，其中高优问题${stats.highPriorityCount}条，问题主要集中在${topCategories || "现有问题分类"}。`,
    causeAnalysis: `${topCategories || "高频问题"}可能涉及产品流程、配置说明、系统稳定性或外部依赖，建议结合具体反馈和运行日志进一步核查对用户使用的影响。`,
    suggestions: `优先围绕${topCategories || "高频问题"}完善FAQ与排查清单、优化错误提示，并持续改进相关产品流程。`,
  };
}

function BatchOverview({ overview }: { overview: BatchAnalysisOverview }) {
  const metrics = [
    {
      label: "已分析反馈",
      value: overview.analyzed,
      description: "成功完成 AI 分析",
      tone: "bg-blue-50 text-blue-700",
    },
    {
      label: "新增反馈",
      value: overview.submitted,
      description: "本次提交反馈总量",
      tone: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "分析失败",
      value: overview.failed,
      description: "未完成分析",
      tone: "bg-red-50 text-red-600",
    },
    {
      label: "待人工复核",
      value: overview.pendingReview,
      description: "高优或判断依据不足",
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "高优问题",
      value: overview.highPriority,
      description: "AI 判断为高优先级",
      tone: "bg-rose-50 text-rose-700",
    },
  ];

  return (
    <div className="mt-4 grid min-h-[285px] flex-1 grid-cols-2 content-center gap-3">
      {metrics.map((metric, index) => (
        <div
          key={metric.label}
          className={`rounded-xl p-4 ${metric.tone} ${index === metrics.length - 1 ? "col-span-2" : ""}`}
        >
          <p className="text-sm font-bold">{metric.label}</p>
          <div className="mt-1 flex items-end justify-between gap-3">
            <p className="text-3xl font-bold tracking-tight">{metric.value}</p>
            <p className="pb-1 text-xs font-medium opacity-70">{metric.description}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function LatestAnalysis({
  mode,
  state,
  batchOverview,
  analysis,
}: {
  mode: AnalysisMode;
  state: AnalysisState;
  batchOverview: BatchAnalysisOverview | null;
  analysis: Analysis | null;
}) {
  if (state === "loading") {
    return (
      <div className="flex min-h-[265px] flex-1 flex-col items-center justify-center" aria-live="polite">
        <span className="h-9 w-9 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
        <p className="mt-4 text-sm font-semibold text-slate-600">
          {mode === "batch" ? "正在批量分析反馈内容..." : "正在分析反馈内容..."}
        </p>
        <div className="mt-6 w-full space-y-3 px-6">
          <div className="h-4 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (mode === "batch" && state === "ready" && batchOverview) {
    return <BatchOverview overview={batchOverview} />;
  }

  if (mode === "single" && state === "ready" && analysis) {
    return (
      <div className="mt-4 flex min-h-[285px] flex-1 flex-col">
        <dl className="space-y-3.5 text-sm">
          <div className="grid grid-cols-[7rem_1fr] items-start gap-3">
            <dt className="font-semibold text-slate-500">问题类型</dt>
            <dd><span className="rounded-full bg-blue-100 px-3 py-1 font-semibold text-blue-700">{analysis.category}</span></dd>
          </div>
          <div className="grid grid-cols-[7rem_1fr] items-start gap-3">
            <dt className="font-semibold text-slate-500">根因归因</dt>
            <dd className="font-semibold leading-6 text-slate-700">{analysis.causeDirection}</dd>
          </div>
          <div className="grid grid-cols-[7rem_1fr] items-start gap-3">
            <dt className="font-semibold text-slate-500">优先级</dt>
            <dd><span className="rounded-full bg-red-100 px-3 py-1 font-bold text-red-600">{analysis.priority}</span></dd>
          </div>
          <div className="grid grid-cols-[7rem_1fr] items-start gap-3">
            <dt className="font-semibold text-slate-500">是否需要产研处理</dt>
            <dd><span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-700">{analysis.needsRd === "待确认" ? "待确认" : analysis.needsRd ? "是" : "否"}</span></dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-500">处理建议</dt>
            <dd className="mt-2 rounded-xl bg-slate-50 p-3 font-medium leading-6 text-slate-700">
              {analysis.suggestion}
            </dd>
          </div>
        </dl>
        <Link
          href="/analysis"
          className="mt-auto inline-flex w-fit items-center rounded-xl border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-600 transition hover:bg-blue-50"
        >
          查看分析详情 →
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-[285px] flex-1 flex-col items-center justify-center text-center">
      <div className="relative h-24 w-32" aria-hidden="true">
        <span className="absolute bottom-1 left-6 h-14 w-20 rounded-xl bg-slate-100" />
        <span className="absolute left-3 top-4 h-8 w-12 rounded-full bg-slate-50" />
        <span className="absolute right-2 top-1 h-7 w-10 rounded-full bg-slate-50" />
        <span className="absolute bottom-7 right-4 h-8 w-8 rounded-full bg-blue-50 text-lg leading-8 text-blue-400">···</span>
      </div>
      <p className="mt-2 text-sm font-bold text-slate-600">暂无分析结果</p>
      <p className="mt-2 text-sm text-slate-400">完成快速分析后，结果将展示在这里</p>
    </div>
  );
}

export function DashboardWorkspace() {
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>("single");
  const [feedback, setFeedback] = useState("");
  const [analysisState, setAnalysisState] = useState<AnalysisState>("empty");
  const [latestSingleAnalysis, setLatestSingleAnalysis] =
    useState<Analysis | null>(null);
  const [error, setError] = useState("");
  const [batchFeedback, setBatchFeedback] = useState("");
  const [batchAnalysisState, setBatchAnalysisState] =
    useState<AnalysisState>("empty");
  const [batchError, setBatchError] = useState("");
  const [batchOverview, setBatchOverview] =
    useState<BatchAnalysisOverview | null>(null);
  const [reportInsightState, setReportInsightState] =
    useState<DashboardReportInsightState | null>(null);
  const [dashboardData, setDashboardData] = useState(emptyDashboardSnapshot);
  const [referenceTime, setReferenceTime] = useState(0);
  const batchRunRef = useRef(0);

  const chartData = useMemo<DashboardChartDatum[]>(
    () =>
      dashboardData.categoryStats.map((item) => ({
        ...item,
        color: categoryColors[item.name],
      })),
    [dashboardData.categoryStats],
  );

  const reportStats = useMemo<DashboardReportStats>(
    () => ({
      feedbackTotal: dashboardData.feedbackCount,
      analyzedTotal: dashboardData.analysisCount,
      highPriorityCount: dashboardData.highPriorityCount,
      top3: dashboardData.categoryStats
        .filter((item) => item.value > 0)
        .sort((left, right) => right.value - left.value)
        .slice(0, 3)
        .map((item) => ({
          category: item.name,
          count: item.value,
          percentage: item.percentage,
        })),
    }),
    [dashboardData],
  );
  const reportStatsKey = JSON.stringify(reportStats);
  const reportInsight =
    reportInsightState?.statsKey === reportStatsKey
      ? reportInsightState.insight
      : buildReportFallback(reportStats);

  const keyMetrics = [
    {
      label: "反馈总数",
      value: dashboardData.feedbackCount.toLocaleString("zh-CN"),
      tone: "bg-blue-50 text-blue-700",
    },
    {
      label: "Bad Case",
      value: dashboardData.badCaseCount.toLocaleString("zh-CN"),
      tone: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "本周已复核",
      value: dashboardData.reviewCount.toLocaleString("zh-CN"),
      tone: "bg-amber-50 text-amber-600",
    },
    {
      label: "高优先级问题",
      value: dashboardData.highPriorityCount.toLocaleString("zh-CN"),
      tone: "bg-red-50 text-red-600",
    },
  ] as const;

  useEffect(() => {
    const refreshDashboard = () => {
      setDashboardData(getDashboardSnapshot());
      setReferenceTime(Date.now());
    };
    refreshDashboard();
    window.addEventListener("storage", refreshDashboard);

    return () => {
      window.removeEventListener("storage", refreshDashboard);
    };
  }, []);

  useEffect(() => {
    const statsForRequest = JSON.parse(reportStatsKey) as DashboardReportStats;
    if (statsForRequest.analyzedTotal === 0) return;

    const controller = new AbortController();
    async function loadReportInsight() {
      try {
        const response = await fetch("/api/dashboard-report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stats: statsForRequest }),
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = (await response.json()) as {
          insight?: DashboardReportInsight;
          error?: string;
        };
        if (!response.ok || !payload.insight) {
          throw new Error(payload.error || "本周复盘报告生成失败。");
        }
        setReportInsightState({
          statsKey: reportStatsKey,
          insight: payload.insight,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("[Dashboard report] AI复盘内容生成失败", error);
      }
    }

    void loadReportInsight();
    return () => controller.abort();
  }, [reportStatsKey]);

  function formatRelativeTime(createdAt: string) {
    const elapsed = referenceTime - new Date(createdAt).getTime();
    if (!Number.isFinite(elapsed) || elapsed < 0) return "刚刚";
    const minutes = Math.floor(elapsed / 60_000);
    if (minutes < 1) return "刚刚";
    if (minutes < 60) return `${minutes}分钟前`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}小时前`;
    return `${Math.floor(hours / 24)}天前`;
  }

  function pasteExample() {
    if (analysisMode === "batch") {
      setBatchFeedback(batchExampleFeedback);
      setBatchError("");
      return;
    }
    setFeedback(exampleFeedback);
    setError("");
  }

  function clearFeedback() {
    if (analysisMode === "batch") {
      batchRunRef.current += 1;
      setBatchFeedback("");
      setBatchError("");
      setBatchOverview(null);
      setBatchAnalysisState("empty");
      return;
    }
    setFeedback("");
    setError("");
    setAnalysisState("empty");
    setLatestSingleAnalysis(null);
  }

  async function startAnalysis() {
    if (analysisMode === "batch") {
      await startBatchAnalysis();
      return;
    }
    if (analysisState === "loading") return;
    if (!feedback.trim()) {
      setError("请输入用户反馈内容");
      return;
    }

    setError("");
    setAnalysisState("loading");
    const now = new Date().toISOString();
    const feedbackRecord: Feedback = {
      id: `feedback-${crypto.randomUUID()}`,
      content: feedback.trim(),
      source: "首页快捷分析",
      occurredAt: now,
      createdAt: now,
    };
    saveFeedback(feedbackRecord);

    try {
      const analysis = await requestFeedbackAnalysis(feedbackRecord);
      saveAnalysis(analysis);
      setLatestSingleAnalysis(analysis);
      setAnalysisState("ready");
      setDashboardData(getDashboardSnapshot());
      setReferenceTime(Date.parse(analysis.createdAt));
    } catch (analysisError) {
      setLatestSingleAnalysis(null);
      setAnalysisState("empty");
      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "分析服务暂时不可用，请稍后重试。",
      );
    }
  }

  function splitBatchFeedback(value: string) {
    return value
      .split(/^\s*---\s*$/m)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function needsManualReview(analysis: Analysis) {
    return (
      analysis.priority === "高" ||
      (analysis.confidence ?? 0.8) < 0.7 ||
      analysis.category === "待确认分类" ||
      analysis.causeDirection === "待确认" ||
      analysis.needsRd === "待确认"
    );
  }

  async function startBatchAnalysis() {
    if (batchAnalysisState === "loading") return;

    const items = splitBatchFeedback(batchFeedback);
    if (items.length === 0) {
      setBatchError("请输入至少一条用户反馈内容");
      return;
    }

    const runId = batchRunRef.current + 1;
    batchRunRef.current = runId;
    setBatchError("");
    setBatchOverview(null);
    setBatchAnalysisState("loading");

    const successfulAnalyses: Analysis[] = [];
    let failed = 0;
    let nextIndex = 0;

    async function analyzeNext() {
      while (nextIndex < items.length) {
        const itemIndex = nextIndex;
        nextIndex += 1;
        const now = new Date().toISOString();
        const currentFeedback: Feedback = {
          id: `feedback-${crypto.randomUUID()}`,
          content: items[itemIndex],
          source: "首页批量分析",
          occurredAt: now,
          createdAt: now,
        };

        saveFeedback(currentFeedback);
        try {
          const analysis = await requestFeedbackAnalysis(currentFeedback);
          saveAnalysis(analysis);
          successfulAnalyses.push(analysis);
        } catch (analysisError) {
          failed += 1;
          console.error("[Dashboard batch analysis] 单条反馈分析失败", {
            feedbackId: currentFeedback.id,
            error:
              analysisError instanceof Error
                ? analysisError.message
                : String(analysisError),
          });
        }
      }
    }

    const workerCount = Math.min(3, items.length);
    await Promise.all(
      Array.from({ length: workerCount }, () => analyzeNext()),
    );

    if (batchRunRef.current !== runId) return;

    const highPriority = successfulAnalyses.filter(
      (analysis) => analysis.priority === "高",
    ).length;
    setBatchOverview({
      analyzed: successfulAnalyses.length,
      submitted: items.length,
      failed,
      pendingReview: successfulAnalyses.filter(needsManualReview).length,
      highPriority,
    });
    saveLastBatchAnalysisIds(
      successfulAnalyses.map((analysis) => analysis.id),
    );
    setBatchAnalysisState("ready");
    setDashboardData(getDashboardSnapshot());
    setReferenceTime(Date.now());
  }

  const activeState =
    analysisMode === "single" ? analysisState : batchAnalysisState;
  const activeValue = analysisMode === "single" ? feedback : batchFeedback;
  const activeError = analysisMode === "single" ? error : batchError;

  return (
    <section className="relative left-1/2 w-[calc(100vw-2.5rem)] -translate-x-1/2 md:w-[calc(100vw-19rem)] md:max-w-[1560px]">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">你好，运营同学👋</h1>
        <p className="mt-3 text-base font-semibold leading-7 text-slate-500 sm:text-xl">
          当前共收集反馈{dashboardData.feedbackCount}条，已生成分析
          {dashboardData.analysisCount}条，筛出{dashboardData.highPriorityCount}条高优先级问题，已复核
          {dashboardData.reviewCount}条
        </p>
      </header>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.02fr_1.12fr_0.92fr]">
        <article className="flex min-h-[375px] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <CardTitle>输入用户反馈，快捷分析</CardTitle>
          <div className="mt-3 flex border-b border-slate-200" role="tablist" aria-label="快捷分析模式">
            {(["single", "batch"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={analysisMode === mode}
                onClick={() => setAnalysisMode(mode)}
                className={`relative px-4 py-2 text-sm font-semibold transition ${
                  analysisMode === mode
                    ? "text-blue-600 after:absolute after:inset-x-0 after:bottom-[-1px] after:h-0.5 after:bg-blue-600"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {mode === "single" ? "单条分析" : "批量分析"}
              </button>
            ))}
          </div>
          <textarea
            value={activeValue}
            onChange={(event) => {
              if (analysisMode === "single") {
                setFeedback(event.target.value);
                if (error) setError("");
              } else {
                setBatchFeedback(event.target.value);
                if (batchError) setBatchError("");
              }
            }}
            maxLength={analysisMode === "single" ? 5000 : undefined}
            placeholder={
              analysisMode === "single"
                ? "请粘贴用户反馈内容（支持长文本）..."
                : "支持批量输入多条用户反馈，不同反馈之间请使用 --- 分隔"
            }
            className="mt-3 min-h-[165px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm font-medium leading-6 text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
          <div className="mt-2 flex items-center justify-between text-xs">
            <p className="font-medium text-red-500" role="alert">{activeError}</p>
            <span className="text-slate-400">
              {analysisMode === "single"
                ? `${feedback.length}/5000`
                : batchOverview
                  ? `本次提交反馈数量：${batchOverview.submitted}`
                  : `已识别 ${splitBatchFeedback(batchFeedback).length} 条反馈`}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={pasteExample} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              粘贴示例
            </button>
            <button type="button" onClick={clearFeedback} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              清空
            </button>
            <button
              type="button"
              onClick={() => void startAnalysis()}
              disabled={activeState === "loading"}
              className="ml-auto rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
            >
              {activeState === "loading"
                ? "分析中..."
                : analysisMode === "batch"
                  ? "批量分析"
                  : "快捷分析"}
            </button>
          </div>
        </article>

        <article className="flex min-h-[375px] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <div className="flex items-center justify-between gap-3">
            <CardTitle>最新分析结果</CardTitle>
            {analysisMode === "batch" &&
              batchAnalysisState === "ready" &&
              batchOverview && (
                <Link
                  href="/analysis?mode=batch"
                  className="shrink-0 text-sm font-semibold text-blue-600 transition hover:text-blue-700"
                >
                  查看详情 &gt;
                </Link>
              )}
          </div>
          <LatestAnalysis
            mode={analysisMode}
            state={activeState}
            batchOverview={batchOverview}
            analysis={latestSingleAnalysis}
          />
        </article>

        <article className="min-h-[375px] rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <CardTitle>本周关键数据</CardTitle>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {keyMetrics.map((metric) => (
              <div key={metric.label} className={`rounded-xl p-4 ${metric.tone}`}>
                <p className="text-sm font-bold">{metric.label}</p>
                <p className="mt-1 text-3xl font-bold tracking-tight">{metric.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-xl bg-slate-50 p-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm font-bold text-slate-700">AI判断一致率</p>
                <p className="mt-1 text-3xl font-bold text-blue-600">
                  {dashboardData.reviewAccuracy === null
                    ? "—"
                    : `${dashboardData.reviewAccuracy}%`}
                </p>
              </div>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-blue-100">
              <div
                className="h-full rounded-full bg-blue-500"
                style={{ width: `${dashboardData.reviewAccuracy ?? 0}%` }}
              />
            </div>
          </div>
        </article>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_1.15fr_0.9fr]">
        <article className="flex min-h-[355px] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <CardTitle>问题分布</CardTitle>
          <div className="mt-2 grid flex-1 items-center sm:grid-cols-[0.9fr_1.1fr]">
            <DashboardDonutChart data={chartData} total={dashboardData.analysisCount} />
            <ul className="space-y-2">
              {chartData.map((item) => (
                <li key={item.name} className="flex items-start gap-2 text-xs">
                  <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                  <span>
                    <span className="block font-semibold leading-5 text-slate-600">{item.name}</span>
                    <span className="text-slate-400">{item.percentage}%（{item.value}）</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <Link href="/distribution" className="ml-auto text-sm font-semibold text-blue-600 hover:text-blue-700">查看更多 →</Link>
        </article>

        <article className="flex min-h-[355px] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <div className="flex items-center gap-3">
            <CardTitle>高优先级问题</CardTitle>
            <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-600">
              {dashboardData.highPriorityCount}
            </span>
          </div>
          <ul className="mt-4 divide-y divide-slate-100">
            {dashboardData.highPriorityAnalyses.map((analysis) => (
              <li key={analysis.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 py-3">
                <span className="rounded-full bg-red-500 px-2.5 py-1 text-xs font-bold text-white">高</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-700">{analysis.summary}</p>
                  <p className="truncate text-xs text-slate-400">{analysis.suggestion}</p>
                </div>
                <span className="text-xs text-slate-400">{formatRelativeTime(analysis.createdAt)}</span>
              </li>
            ))}
          </ul>
          <Link href="/high-priority" className="ml-auto mt-auto text-sm font-semibold text-blue-600 hover:text-blue-700">查看全部待处理 →</Link>
        </article>

        <article className="flex min-h-[355px] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <div className="flex items-center justify-between gap-3">
            <CardTitle>本周复盘报告</CardTitle>
            <Link href="/report" className="shrink-0 text-sm font-semibold text-blue-600 hover:text-blue-700">查看完整报告</Link>
          </div>
          <p className="mt-2 text-xs font-medium text-slate-400">
            反馈总数 {reportStats.feedbackTotal} · 已分析反馈 {reportStats.analyzedTotal} · 高优问题 {reportStats.highPriorityCount}
          </p>
          <div className="mt-4 space-y-3 text-xs leading-5 text-slate-600">
            <section className="rounded-xl bg-slate-50 p-3">
              <h3 className="font-bold text-slate-800">本周问题总结</h3>
              <p className="mt-1">{reportInsight.summary}</p>
              <p className="mt-2 border-t border-slate-200 pt-2">
                <strong className="text-slate-700">问题原因分析：</strong>
                {reportInsight.causeAnalysis}
              </p>
            </section>
            <section className="rounded-xl bg-slate-50 p-3">
              <h3 className="font-bold text-slate-800">Top 3 高频问题</h3>
              <ol className="mt-1 space-y-1">
                {reportStats.top3.length > 0 ? (
                  reportStats.top3.map((item, index) => (
                    <li key={item.category}>
                      {index + 1}. {item.category} · {item.count}（{item.percentage}%）
                    </li>
                  ))
                ) : (
                  <li>暂无已分析反馈</li>
                )}
              </ol>
            </section>
            <section className="rounded-xl bg-slate-50 p-3">
              <h3 className="font-bold text-slate-800">优化建议</h3>
              <p className="mt-1">{reportInsight.suggestions}</p>
            </section>
          </div>
        </article>
      </div>
    </section>
  );
}
