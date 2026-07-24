"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  readLastBatchAnalysisIds,
  saveLastBatchAnalysisIds,
} from "@/data/analysis/last-batch-analysis";
import { requestFeedbackAnalysis } from "@/data/analysis/request-feedback-analysis";
import {
  getAnalysisById,
  saveAnalysis,
  saveFeedback,
} from "@/data/repositories/feedbackops-repository";
import type { Analysis, Feedback } from "@/types/feedbackops";

const MAX_FEEDBACK_LENGTH = 5000;

const quickExamples = [
  "工作流节点配置后一直报错",
  "知识库关联后无法识别内容",
  "调用 API 返回 500 错误，不知道是参数问题还是平台问题。",
];

const resultFeatures = [
  ["反馈摘要", "提炼反馈的核心内容和关键诉求", "▤"],
  ["问题分类", "识别问题类型及涉及模块", "◈"],
  ["归因方向", "分析可能的原因及责任方", "◎"],
  ["优先级", "判断问题影响范围和优先级", "◇"],
  ["是否需要产研处理", "判断是否需要产研介入和修复", "♙"],
  ["处理建议", "针对问题提供处理建议", "⌁"],
  ["判断依据", "说明分析结论的判断依据", "▣"],
] as const;

type AnalysisState = "idle" | "loading" | "complete";
type AnalysisMode = "single" | "batch";

function createFeedback(content: string, source = "反馈分析页"): Feedback {
  const timestamp = new Date().toISOString();
  const randomId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return {
    id: `feedback-${randomId}`,
    content,
    source,
    occurredAt: timestamp,
    createdAt: timestamp,
  };
}

export function AnalysisWorkspace() {
  const router = useRouter();
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>("single");
  const [feedback, setFeedback] = useState("");
  const [analysisState, setAnalysisState] = useState<AnalysisState>("idle");
  const [currentAnalysis, setCurrentAnalysis] = useState<Analysis | null>(null);
  const [batchFeedback, setBatchFeedback] = useState("");
  const [batchAnalysisState, setBatchAnalysisState] =
    useState<AnalysisState>("idle");
  const [batchAnalyses, setBatchAnalyses] = useState<Analysis[]>([]);
  const [selectedBatchAnalysis, setSelectedBatchAnalysis] =
    useState<Analysis | null>(null);
  const [batchError, setBatchError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") !== "batch") return;

    const restoreTimer = window.setTimeout(() => {
      const restoredAnalyses = readLastBatchAnalysisIds()
        .map((analysisId) => getAnalysisById(analysisId))
        .filter((analysis): analysis is Analysis => Boolean(analysis));

      setAnalysisMode("batch");
      setBatchAnalyses(restoredAnalyses);
      setBatchAnalysisState("complete");
    }, 0);

    return () => window.clearTimeout(restoreTimer);
  }, []);

  async function handleAnalyze() {
    if (analysisMode === "batch") {
      await handleBatchAnalyze();
      return;
    }
    if (analysisState === "loading") return;
    const content = feedback.trim();
    if (!content) return;

    const feedbackRecord = createFeedback(content);
    saveFeedback(feedbackRecord);

    setAnalysisState("loading");
    try {
      const analysis = await requestFeedbackAnalysis(feedbackRecord);
      saveAnalysis(analysis);
      setCurrentAnalysis(analysis);
      setAnalysisState("complete");
    } catch (error) {
      setAnalysisState("idle");
      setCurrentAnalysis(null);
      window.alert(
        error instanceof Error ? error.message : "分析服务暂时不可用，请稍后重试。",
      );
    }
  }

  function splitBatchFeedback(value: string) {
    return value
      .split(/^\s*---\s*$/m)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  async function handleBatchAnalyze() {
    if (batchAnalysisState === "loading") return;
    const items = splitBatchFeedback(batchFeedback);
    if (items.length === 0) return;

    setBatchAnalysisState("loading");
    setBatchAnalyses([]);
    setSelectedBatchAnalysis(null);
    setBatchError("");

    const completed: Analysis[] = [];
    let failed = 0;
    let nextIndex = 0;

    async function analyzeNext() {
      while (nextIndex < items.length) {
        const itemIndex = nextIndex;
        nextIndex += 1;
        const feedbackRecord = createFeedback(
          items[itemIndex],
          "反馈分析页-批量反馈",
        );
        saveFeedback(feedbackRecord);

        try {
          const analysis = await requestFeedbackAnalysis(feedbackRecord);
          saveAnalysis(analysis);
          completed.push(analysis);
        } catch (error) {
          failed += 1;
          console.error("[Analysis batch] 单条反馈分析失败", {
            feedbackId: feedbackRecord.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }

    const workerCount = Math.min(3, items.length);
    await Promise.all(
      Array.from({ length: workerCount }, () => analyzeNext()),
    );

    setBatchAnalyses(completed);
    saveLastBatchAnalysisIds(completed.map((analysis) => analysis.id));
    setBatchAnalysisState("complete");
    if (failed > 0) {
      setBatchError(
        `本次提交 ${items.length} 条，成功分析 ${completed.length} 条，失败 ${failed} 条。`,
      );
    }
  }

  const activeState =
    analysisMode === "single" ? analysisState : batchAnalysisState;
  const activeValue = analysisMode === "single" ? feedback : batchFeedback;

  return (
    <section className="relative left-1/2 w-[calc(100vw-2.5rem)] -translate-x-1/2 md:w-[calc(100vw-19rem)] md:max-w-[1500px]">
      <h1 className="text-3xl font-bold tracking-tight text-slate-950">反馈分析</h1>
      <div
        className="mt-5 flex w-fit rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
        role="tablist"
        aria-label="反馈分析模式"
      >
        {(["single", "batch"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={analysisMode === mode}
            onClick={() => setAnalysisMode(mode)}
            className={`rounded-lg px-6 py-2.5 text-sm font-semibold transition ${
              analysisMode === mode
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
            }`}
          >
            {mode === "single" ? "单条反馈" : "批量反馈"}
          </button>
        ))}
      </div>

      <div className="mt-4 grid items-stretch gap-6 xl:grid-cols-[minmax(310px,0.34fr)_minmax(620px,0.66fr)]">
        <section className="flex min-h-[680px] flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_28px_rgba(15,23,42,0.035)]">
          <div className="flex items-center gap-2.5 text-base font-semibold text-slate-700">
            <span className="text-xl text-blue-600" aria-hidden="true">
              ⌁
            </span>
            {analysisMode === "single" ? "输入用户反馈" : "批量输入用户反馈"}
          </div>

          <div className="relative mt-5">
            <textarea
              value={activeValue}
              onChange={(event) => {
                if (analysisMode === "single") {
                  setFeedback(event.target.value);
                  if (analysisState === "complete") {
                    setAnalysisState("idle");
                    setCurrentAnalysis(null);
                  }
                } else {
                  setBatchFeedback(event.target.value);
                  setBatchError("");
                  if (batchAnalysisState === "complete") {
                    setBatchAnalysisState("idle");
                    setBatchAnalyses([]);
                    setSelectedBatchAnalysis(null);
                  }
                }
              }}
              maxLength={analysisMode === "single" ? MAX_FEEDBACK_LENGTH : undefined}
              aria-label="用户反馈内容"
              placeholder={
                analysisMode === "single"
                  ? "请输入用户反馈内容（支持长文本）..."
                  : "支持批量输入多条用户反馈，不同反馈之间请使用 --- 分隔"
              }
              className={`${analysisMode === "single" ? "h-36" : "h-44"} w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50`}
            />
            <span className="pointer-events-none absolute bottom-3 right-4 text-xs text-slate-400">
              {analysisMode === "single"
                ? `${feedback.length}/${MAX_FEEDBACK_LENGTH}`
                : `已识别 ${splitBatchFeedback(batchFeedback).length} 条`}
            </span>
          </div>

          {analysisMode === "single" ? (
            <div className="mt-6 px-3">
              <h2 className="text-base font-semibold text-slate-950">快速示例</h2>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-500">
                {quickExamples.map((example) => (
                  <li key={example} className="flex gap-2">
                    <span className="text-slate-300">·</span>
                    <span>{example}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="mt-6 rounded-xl bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-700">
              每段文本将作为一条独立反馈进行分析；单条反馈可以包含多行，反馈之间请单独使用一行 <strong>---</strong> 分隔。
            </div>
          )}

          {analysisMode === "batch" && batchError && (
            <p className="mt-3 text-sm font-medium text-amber-600" role="status">
              {batchError}
            </p>
          )}

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={activeState === "loading"}
            className="mt-auto flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:bg-blue-400"
          >
            {activeState === "loading" && (
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/45 border-t-white"
              />
            )}
            {activeState === "loading"
              ? analysisMode === "batch"
                ? "正在批量分析..."
                : "正在分析..."
              : analysisMode === "batch"
                ? "开始批量分析"
                : "开始分析"}
          </button>
        </section>

        <section className="min-h-[680px] rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_28px_rgba(15,23,42,0.035)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              {analysisMode === "single" ? "分析结果（AI生成）" : "批量分析结果"}
            </h2>
            {analysisMode === "single" && analysisState === "complete" && (
              <button
                type="button"
                onClick={() => router.push("/review")}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 transition hover:border-blue-400 hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <span className="text-blue-600" aria-hidden="true">
                  ♙
                </span>
                进入人工复核
              </button>
            )}
            {analysisMode === "batch" && selectedBatchAnalysis && (
              <button
                type="button"
                onClick={() => setSelectedBatchAnalysis(null)}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 transition hover:border-blue-400 hover:text-blue-600"
              >
                返回批量列表
              </button>
            )}
          </div>

          <div className="mt-6 min-h-[570px]" aria-live="polite">
            {analysisMode === "single" ? (
              <>
                {analysisState === "idle" && <EmptyAnalysis />}
                {analysisState === "loading" && <LoadingAnalysis />}
                {analysisState === "complete" && currentAnalysis && (
                  <CompletedAnalysis analysis={currentAnalysis} />
                )}
              </>
            ) : (
              <>
                {batchAnalysisState === "idle" && <EmptyBatchAnalysis />}
                {batchAnalysisState === "loading" && <LoadingBatchAnalysis />}
                {batchAnalysisState === "complete" && selectedBatchAnalysis && (
                  <CompletedAnalysis analysis={selectedBatchAnalysis} />
                )}
                {batchAnalysisState === "complete" && !selectedBatchAnalysis && (
                  <BatchAnalysisTable
                    analyses={batchAnalyses}
                    onView={setSelectedBatchAnalysis}
                  />
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}

function EmptyAnalysis() {
  return (
    <div className="flex min-h-[570px] flex-col">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 py-8 text-center lg:flex-row lg:text-left">
        <div className="relative h-32 w-28 shrink-0" aria-hidden="true">
          <div className="absolute left-0 top-0 h-28 w-20 rounded-xl bg-sky-300 shadow-sm">
            <span className="absolute right-0 top-0 h-8 w-8 rounded-bl-lg bg-white/90" />
            <span className="absolute left-5 top-12 h-2 w-10 bg-white" />
            <span className="absolute left-5 top-18 h-2 w-10 bg-white" />
          </div>
          <div className="absolute bottom-0 right-0 flex h-12 w-12 items-center justify-center rounded-xl border-4 border-white bg-sky-700 text-xl text-white shadow-sm">
            ✦
          </div>
        </div>
        <div>
          <h3 className="text-xl font-bold leading-8 text-slate-950 sm:text-2xl">
            输入一条用户反馈，AI将自动化生成结构化分析结果
          </h3>
          <p className="mt-3 text-base font-medium text-slate-500">
            AI将从多个维度对反馈进行分析，帮助你快速定位问题和给出处理建议
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {resultFeatures.map(([title, description, icon]) => (
          <div
            key={title}
            className="min-h-32 rounded-xl border border-slate-200 bg-white p-4"
          >
            <span className="text-xl font-semibold text-blue-600" aria-hidden="true">
              {icon}
            </span>
            <h4 className="mt-2 font-semibold text-slate-950">{title}</h4>
            <p className="mt-1 text-sm leading-5 text-slate-500">{description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function LoadingAnalysis() {
  return (
    <div className="flex min-h-[570px] flex-col items-center justify-center text-center">
      <span
        aria-hidden="true"
        className="h-11 w-11 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600"
      />
      <h3 className="mt-5 text-lg font-semibold text-slate-900">正在生成分析结果</h3>
      <p className="mt-2 text-sm text-slate-500">正在识别问题类型、归因方向和处理优先级…</p>
    </div>
  );
}

function EmptyBatchAnalysis() {
  return (
    <div className="flex min-h-[570px] flex-col items-center justify-center text-center">
      <div
        className="flex h-24 w-24 items-center justify-center rounded-3xl bg-blue-50 text-4xl text-blue-500"
        aria-hidden="true"
      >
        ≡
      </div>
      <h3 className="mt-6 text-xl font-bold text-slate-950">
        输入多条用户反馈，批量生成分析结果
      </h3>
      <p className="mt-3 max-w-lg text-sm font-medium leading-6 text-slate-500">
        系统将逐条识别问题分类、归因方向和优先级，分析完成后在此展示结果列表。
      </p>
    </div>
  );
}

function LoadingBatchAnalysis() {
  return (
    <div className="flex min-h-[570px] flex-col items-center justify-center text-center">
      <span
        aria-hidden="true"
        className="h-11 w-11 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600"
      />
      <h3 className="mt-5 text-lg font-semibold text-slate-900">
        正在批量生成分析结果
      </h3>
      <p className="mt-2 text-sm text-slate-500">
        每条反馈将独立完成 AI 分析，请稍候…
      </p>
    </div>
  );
}

function BatchAnalysisTable({
  analyses,
  onView,
}: {
  analyses: Analysis[];
  onView: (analysis: Analysis) => void;
}) {
  if (analyses.length === 0) {
    return (
      <div className="flex min-h-[570px] flex-col items-center justify-center text-center">
        <p className="text-lg font-semibold text-slate-800">暂无成功的分析结果</p>
        <p className="mt-2 text-sm text-slate-500">请检查服务状态后重新提交。</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] table-fixed text-left text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="w-[16%] px-4 py-4 font-semibold">问题类型</th>
              <th className="w-[24%] px-4 py-4 font-semibold">反馈摘要</th>
              <th className="w-[12%] px-4 py-4 font-semibold">归因方向</th>
              <th className="w-[13%] px-4 py-4 font-semibold">AI判断优先级</th>
              <th className="w-[13%] px-4 py-4 font-semibold">是否需要产研</th>
              <th className="w-[14%] px-4 py-4 font-semibold">创建时间</th>
              <th className="w-[8%] px-4 py-4 font-semibold">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white text-slate-600">
            {analyses.map((analysis) => (
              <tr key={analysis.id} className="transition hover:bg-blue-50/40">
                <td className="px-4 py-4">
                  <span className="line-clamp-2 font-semibold text-slate-700">
                    {analysis.category}
                  </span>
                </td>
                <td className="px-4 py-4">
                  <p className="line-clamp-2 leading-6">{analysis.summary}</p>
                </td>
                <td className="px-4 py-4">{analysis.causeDirection}</td>
                <td className="px-4 py-4">
                  <PriorityPill priority={analysis.priority} />
                </td>
                <td className="px-4 py-4">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                      analysis.needsRd === true
                        ? "bg-amber-100 text-amber-700"
                        : analysis.needsRd === "待确认"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {formatNeedsRd(analysis.needsRd)}
                  </span>
                </td>
                <td className="px-4 py-4 text-xs leading-5 text-slate-500">
                  {new Date(analysis.createdAt).toLocaleString("zh-CN", {
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })}
                </td>
                <td className="px-4 py-4">
                  <button
                    type="button"
                    onClick={() => onView(analysis)}
                    className="font-semibold text-blue-600 transition hover:text-blue-700"
                  >
                    查看详情
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompletedAnalysis({ analysis }: { analysis: Analysis }) {
  return (
    <div className="grid gap-4 lg:grid-cols-6">
      <ResultCard title="反馈摘要" className="lg:col-span-2">
        <p>{analysis.summary}</p>
      </ResultCard>

      <ResultCard title="问题分类" className="lg:col-span-2">
        <Pill tone="blue">{analysis.category}</Pill>
      </ResultCard>

      <ResultCard title="归因方向" className="lg:col-span-2">
        <Pill tone="blue">{analysis.causeDirection}</Pill>
      </ResultCard>

      <ResultCard title="AI判断优先级" className="lg:col-span-3">
        <PriorityPill priority={analysis.priority} />
      </ResultCard>

      <ResultCard title="是否需要产研处理" className="lg:col-span-3">
        <Pill tone="gray">{formatNeedsRd(analysis.needsRd)}</Pill>
      </ResultCard>

      <ResultCard title="处理建议" className="lg:col-span-6">
        <p>{analysis.suggestion}</p>
      </ResultCard>

      <ResultCard title="判断依据" className="lg:col-span-6">
        <p>{analysis.reasoning}</p>
      </ResultCard>
    </div>
  );
}

function ResultCard({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <article className={`rounded-xl bg-slate-50 p-5 ${className ?? ""}`}>
      <h3 className="text-lg font-semibold text-slate-950">{title}</h3>
      <div className="mt-3 text-sm font-medium leading-6 text-slate-500">{children}</div>
    </article>
  );
}

function Pill({
  tone,
  children,
}: {
  tone: "blue" | "red" | "gray";
  children: React.ReactNode;
}) {
  const styles = {
    blue: "bg-blue-100 text-blue-700",
    red: "bg-red-100 text-red-600",
    gray: "bg-slate-200 text-slate-700",
  } as const;

  return (
    <span className={`inline-flex rounded-md px-3 py-1 text-sm font-semibold ${styles[tone]}`}>
      {children}
    </span>
  );
}

function PriorityPill({ priority }: { priority: Analysis["priority"] }) {
  const styles: Record<Analysis["priority"], string> = {
    高: "bg-red-100 text-red-600",
    中: "bg-orange-100 text-orange-700",
    低: "bg-slate-200 text-slate-600",
    待确认: "bg-slate-200 text-slate-600",
  };

  return (
    <span className={`inline-flex rounded-md px-3 py-1 text-sm font-semibold ${styles[priority]}`}>
      {priority}
    </span>
  );
}

function formatNeedsRd(value: Analysis["needsRd"]) {
  return value === "待确认" ? "待确认" : value ? "是" : "否";
}
