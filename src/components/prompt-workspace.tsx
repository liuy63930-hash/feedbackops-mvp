"use client";

import { useEffect, useState } from "react";
import {
  getPromptIterationViews,
  type PromptEvaluationStatus,
  type PromptIterationView,
} from "@/data/queries/prompt-query";
import {
  getAgentEvaluation,
  type AgentEvaluationData,
} from "@/data/queries/agent-evaluation-query";
import {
  getBadCasesFromRepositories,
  setBadCasePromptIteration,
} from "@/data/queries/bad-case-query";
import type {
  AnalysisResult,
  BadCase,
  BadCaseCorrection,
  BadCaseReason,
} from "@/types/feedbackops";

type PromptTab = "iterations" | "badCases";
type EvaluationStatus = PromptEvaluationStatus;
type PromptIteration = PromptIterationView;

const emptyAgentEvaluation: AgentEvaluationData = {
  classificationAccuracy: null,
  priorityAccuracy: null,
  overallAccuracy: null,
  evaluatedAt: null,
  sampleSize: 0,
};

export function PromptWorkspace() {
  const [activeTab, setActiveTab] = useState<PromptTab>("iterations");
  const [repositoryIterations, setRepositoryIterations] = useState<PromptIteration[]>([]);
  const [localIterations, setLocalIterations] = useState<PromptIteration[]>([]);
  const [badCases, setBadCases] = useState<BadCase[]>([]);
  const [expandedBadCaseId, setExpandedBadCaseId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [agentEvaluation, setAgentEvaluation] = useState<AgentEvaluationData>(
    emptyAgentEvaluation,
  );
  const iterations = [...localIterations, ...repositoryIterations].sort(
    (left, right) =>
      new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
  );

  useEffect(() => {
    const refresh = () => {
      const latestBadCases = getBadCasesFromRepositories();
      setBadCases(latestBadCases);
      setRepositoryIterations(getPromptIterationViews());
      setAgentEvaluation(getAgentEvaluation());
    };
    refresh();
    const deferredRefresh = window.setTimeout(refresh, 0);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);

    return () => {
      window.clearTimeout(deferredRefresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  function changeTab(tab: PromptTab) {
    setActiveTab(tab);
    setExpandedBadCaseId(null);
  }

  function addIteration(iteration: PromptIteration) {
    setLocalIterations((current) => [...current, iteration]);
    setShowCreateModal(false);
  }

  function togglePromptIteration(badCase: BadCase) {
    const updated = setBadCasePromptIteration(
      badCase.id,
      !badCase.includedInPromptIteration,
    );
    if (!updated) return;
    setBadCases((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
    setRepositoryIterations(getPromptIterationViews());
  }

  return (
    <section className="relative left-1/2 w-[calc(100vw-2.5rem)] -translate-x-1/2 md:w-[calc(100vw-19rem)] md:max-w-[1500px]">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
          Prompt 迭代
        </h1>
        <p className="mt-2 text-base font-medium text-slate-500 sm:text-lg">
          记录 Bad Case 和规则迭代过程
        </p>
      </header>

      <AgentEvaluationCard evaluation={agentEvaluation} />

      <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-4">
          <TabButton
            label="迭代记录"
            active={activeTab === "iterations"}
            onClick={() => changeTab("iterations")}
          />
          <TabButton
            label="Bad Case 池"
            active={activeTab === "badCases"}
            onClick={() => changeTab("badCases")}
          />
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="h-11 rounded-lg bg-blue-600 px-7 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          新建迭代记录
        </button>
      </div>

      <div className="mt-8">
        {activeTab === "iterations" ? (
          <IterationTable iterations={iterations} />
        ) : (
          <BadCaseTable
            badCases={badCases}
            expandedId={expandedBadCaseId}
            onToggle={(id) =>
              setExpandedBadCaseId((current) => (current === id ? null : id))
            }
            onTogglePromptIteration={togglePromptIteration}
          />
        )}
      </div>

      {showCreateModal && (
        <CreateIterationModal
          onClose={() => setShowCreateModal(false)}
          onSave={addIteration}
        />
      )}
    </section>
  );
}

function AgentEvaluationCard({
  evaluation,
}: {
  evaluation: AgentEvaluationData;
}) {
  const metrics = [
    {
      label: "分类准确率",
      value: evaluation.classificationAccuracy,
      description: "AI分类结果与人工复核分类结果一致的比例",
    },
    {
      label: "优先级准确率",
      value: evaluation.priorityAccuracy,
      description: "AI优先级判断与人工复核结果一致的比例",
    },
    {
      label: "综合一致率",
      value: evaluation.overallAccuracy,
      description: "AI分类和优先级同时与人工复核结果一致的比例",
    },
  ];

  return (
    <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.035)]">
      <div className="px-6 py-5 sm:px-7">
        <h2 className="text-lg font-bold text-slate-950">Agent效果评估</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {metrics.map((metric) => (
            <article
              key={metric.label}
              className="rounded-xl border border-blue-100 bg-blue-50/60 px-5 py-4"
            >
              <p className="text-sm font-semibold text-slate-600">{metric.label}</p>
              <p
                className={`mt-2 font-bold tracking-tight text-blue-600 ${
                  metric.value === null ? "text-base" : "text-3xl"
                }`}
              >
                {metric.value === null ? "暂无评估数据" : `${metric.value}%`}
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                {metric.description}
              </p>
            </article>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-slate-100 bg-slate-50/70 px-6 py-3 text-sm text-slate-500 sm:px-7">
        <p>
          最近评估时间：
          <span className="font-semibold text-slate-700">
            {evaluation.evaluatedAt ?? "—"}
          </span>
        </p>
        <p>
          评估样本量：
          <span className="font-semibold text-slate-700">{evaluation.sampleSize}条人工复核数据</span>
        </p>
      </div>
    </section>
  );
}

function TabButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-11 min-w-32 rounded-lg border px-5 text-sm font-semibold transition ${
        active
          ? "border-blue-500 bg-white text-blue-600 shadow-[0_4px_12px_rgba(37,99,235,0.16)]"
          : "border-slate-300 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600"
      }`}
    >
      {label}
    </button>
  );
}

function IterationTable({ iterations }: { iterations: PromptIteration[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.025)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] table-fixed text-left">
          <thead className="bg-slate-100 text-sm font-semibold text-slate-700">
            <tr>
              <th className="w-[12%] px-7 py-5">版本</th>
              <th className="w-[15%] px-7 py-5">更新时间</th>
              <th className="w-[22%] px-7 py-5">迭代说明</th>
              <th className="w-[31%] px-7 py-5">主要修改点</th>
              <th className="w-[20%] px-7 py-5">验证结果</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {iterations.map((iteration) => (
              <tr key={iteration.id} className="align-top">
                <td className="px-7 py-7 text-xl font-bold text-blue-700">
                  {iteration.version}
                </td>
                <td className="px-7 py-7 text-sm font-medium leading-6 text-slate-500">
                  <span className="block">{formatDateTime(iteration.updatedAt).date}</span>
                  <span className="block">{formatDateTime(iteration.updatedAt).time}</span>
                </td>
                <td className="px-7 py-7 text-sm font-medium leading-6 text-slate-700">
                  {iteration.evidence ? (
                    <IterationEvidence evidence={iteration.evidence} />
                  ) : (
                    iteration.description
                  )}
                </td>
                <td className="px-7 py-7 text-sm font-medium leading-6 text-slate-700">
                  {iteration.evidence ? (
                    <IterationOptimization evidence={iteration.evidence} />
                  ) : (
                    iteration.changes
                  )}
                </td>
                <td className="px-7 py-7">
                  <ValidationResult status={iteration.evaluationStatus} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function IterationEvidence({
  evidence,
}: {
  evidence: NonNullable<PromptIteration["evidence"]>;
}) {
  return (
    <dl className="space-y-2">
      <IterationDetail label="原始问题" value={evidence.originalFeedback} />
      <IterationDetail label="AI原判断" value={evidence.originalJudgment} />
      <IterationDetail label="人工修正" value={evidence.correctedJudgment} />
      <IterationDetail label="偏差原因" value={evidence.deviationReason} />
    </dl>
  );
}

function IterationOptimization({
  evidence,
}: {
  evidence: NonNullable<PromptIteration["evidence"]>;
}) {
  return (
    <dl className="space-y-3">
      <IterationDetail label="优化方向" value={evidence.optimizationDirection} />
      <IterationDetail label="优化后 Prompt" value={evidence.optimizedPrompt} />
    </dl>
  );
}

function IterationDetail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm leading-5 text-slate-700">{value}</dd>
    </div>
  );
}

function formatDateTime(value: string) {
  const [date, rawTime = ""] = value.split("T");
  return { date, time: rawTime.slice(0, 5) };
}

const validationResultByStatus: Record<
  EvaluationStatus,
  {
    classificationAccuracy: number;
    priorityAccuracy: number;
    overallAccuracy: number;
  }
> = {
  基准版本: {
    classificationAccuracy: 86,
    priorityAccuracy: 72,
    overallAccuracy: 65,
  },
  待评测: {
    classificationAccuracy: 86,
    priorityAccuracy: 72,
    overallAccuracy: 65,
  },
  已完成首轮评测: {
    classificationAccuracy: 86,
    priorityAccuracy: 72,
    overallAccuracy: 65,
  },
};

function ValidationResult({ status }: { status: EvaluationStatus }) {
  const result = validationResultByStatus[status];

  return (
    <dl className="space-y-1 text-xs leading-5 text-slate-600">
      <div className="flex items-center justify-between gap-3">
        <dt>分类一致率</dt>
        <dd className="font-semibold text-slate-800">{result.classificationAccuracy}%</dd>
      </div>
      <div className="flex items-center justify-between gap-3">
        <dt>优先级一致率</dt>
        <dd className="font-semibold text-slate-800">{result.priorityAccuracy}%</dd>
      </div>
      <div className="flex items-center justify-between gap-3">
        <dt>综合一致率</dt>
        <dd className="font-semibold text-blue-600">{result.overallAccuracy}%</dd>
      </div>
    </dl>
  );
}

function BadCaseTable({
  badCases,
  expandedId,
  onToggle,
  onTogglePromptIteration,
}: {
  badCases: BadCase[];
  expandedId: string | null;
  onToggle: (id: string) => void;
  onTogglePromptIteration: (badCase: BadCase) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.025)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1280px] table-fixed text-left">
          <thead className="bg-slate-100 text-sm font-semibold text-slate-700">
            <tr>
              <th className="w-[19%] px-5 py-5">原始反馈摘要</th>
              <th className="w-[10%] px-5 py-5">Case 类型</th>
              <th className="w-[17%] px-5 py-5">AI 原判断</th>
              <th className="w-[17%] px-5 py-5">人工修正</th>
              <th className="w-[23%] px-5 py-5">偏差原因</th>
              <th className="w-[9%] px-5 py-5">Prompt 迭代</th>
              <th className="w-[5%] px-5 py-5">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
            {badCases.map((badCase) => {
              const isExpanded = expandedId === badCase.id;

              return (
                <BadCaseRows
                  key={badCase.id}
                  badCase={badCase}
                  expanded={isExpanded}
                  onToggle={() => onToggle(badCase.id)}
                  onTogglePromptIteration={() => onTogglePromptIteration(badCase)}
                />
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BadCaseRows({
  badCase,
  expanded,
  onToggle,
  onTogglePromptIteration,
}: {
  badCase: BadCase;
  expanded: boolean;
  onToggle: () => void;
  onTogglePromptIteration: () => void;
}) {
  return (
    <>
      <tr className={`align-top transition ${expanded ? "bg-slate-50" : "hover:bg-slate-50/70"}`}>
        <td className="px-5 py-5 font-medium">{summarizeFeedback(badCase.originalFeedback)}</td>
        <td className="px-5 py-5">
          <CaseTypeBadge reason={badCase.generationReason} />
        </td>
        <td className="px-5 py-5 leading-6">{formatResultSummary(badCase.originalResult)}</td>
        <td className="px-5 py-5 leading-6">{formatResultSummary(badCase.correctedResult)}</td>
        <td className="px-5 py-5 leading-6 text-slate-600">{badCase.deviationReason}</td>
        <td className="px-5 py-5">
          <IterationStatusBadge included={badCase.includedInPromptIteration} />
        </td>
        <td className="px-5 py-5">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="font-semibold text-blue-600 hover:text-blue-800"
          >
            {expanded ? "收起" : "展开"}
          </button>
        </td>
      </tr>

      {expanded && (
        <tr>
          <td colSpan={7} className="bg-blue-50/55 px-7 py-7">
            <div className="grid gap-6 lg:grid-cols-3">
              <ExpandedSection title="原始反馈全文">
                <p>{badCase.originalFeedback}</p>
              </ExpandedSection>

              <ExpandedResult title="AI 原判断" result={badCase.originalResult} tone="original" />
              <ExpandedResult
                title="人工修正"
                result={badCase.correctedResult}
                tone="corrected"
              />

              <ExpandedSection title="偏差原因" className="lg:col-span-2">
                <p>{badCase.deviationReason}</p>
              </ExpandedSection>

              <ExpandedSection title="记录信息">
                <dl className="space-y-2">
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Case 类型</dt>
                    <dd><CaseTypeBadge reason={badCase.generationReason} /></dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Prompt 版本</dt>
                    <dd className="font-semibold text-blue-700">{badCase.promptVersion}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">创建时间</dt>
                    <dd>
                      {formatDateTime(badCase.createdAt).date}{" "}
                      {formatDateTime(badCase.createdAt).time}
                    </dd>
                  </div>
                </dl>
                <button
                  type="button"
                  onClick={onTogglePromptIteration}
                  className={`mt-4 h-9 w-full rounded-lg border px-4 text-sm font-semibold transition ${
                    badCase.includedInPromptIteration
                      ? "border-blue-600 bg-blue-600 text-white hover:bg-blue-700"
                      : "border-blue-500 bg-white text-blue-600 hover:bg-blue-50"
                  }`}
                >
                  {badCase.includedInPromptIteration
                    ? "取消进入 Prompt 迭代"
                    : "标记进入 Prompt 迭代"}
                </button>
              </ExpandedSection>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function CaseTypeBadge({ reason }: { reason: BadCaseReason }) {
  const labels: Record<BadCaseReason, string> = {
    review_incorrect: "AI错误",
    partially_correct: "部分正确",
    high_priority_unconfirmed: "高优待确认",
  };
  const styles: Record<BadCaseReason, string> = {
    review_incorrect: "bg-red-100 text-red-700",
    partially_correct: "bg-amber-100 text-amber-700",
    high_priority_unconfirmed: "bg-slate-200 text-slate-600",
  };

  return (
    <span className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${styles[reason]}`}>
      {labels[reason]}
    </span>
  );
}

function IterationStatusBadge({ included }: { included: boolean }) {
  return (
    <span
      className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${
        included ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-500"
      }`}
    >
      {included ? "已进入" : "未进入"}
    </span>
  );
}

function summarizeFeedback(feedback: string) {
  return feedback.length > 34 ? `${feedback.slice(0, 34)}…` : feedback;
}

function formatResultSummary(result: AnalysisResult | BadCaseCorrection | null) {
  if (!result) return "待人工复核";
  const additionalTags =
    "additionalTags" in result && result.additionalTags.length > 0
      ? ` / 标签：${result.additionalTags.join("、")}`
      : "";
  const needsRd = result.needsRd === "待确认" ? "待确认" : result.needsRd ? "是" : "否";
  return `${result.category} / ${result.priority} / ${needsRd}${additionalTags}`;
}

function ExpandedSection({
  title,
  className = "",
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-xl border border-blue-100 bg-white p-5 ${className}`}>
      <h3 className="text-base font-semibold text-slate-950">{title}</h3>
      <div className="mt-3 text-sm leading-6 text-slate-700">{children}</div>
    </section>
  );
}

function ExpandedResult({
  title,
  result,
  tone,
}: {
  title: string;
  result: AnalysisResult | BadCaseCorrection | null;
  tone: "original" | "corrected";
}) {
  return (
    <section className="rounded-xl border border-blue-100 bg-white p-5">
      <h3
        className={`text-base font-semibold ${
          tone === "corrected" ? "text-blue-700" : "text-slate-950"
        }`}
      >
        {title}
      </h3>
      {result ? (
        <dl className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <dt className="text-slate-500">问题分类</dt>
          <dd>{result.category}</dd>
        </div>
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <dt className="text-slate-500">优先级</dt>
          <dd>{result.priority}</dd>
        </div>
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <dt className="text-slate-500">是否需要产研介入</dt>
          <dd>{result.needsRd === "待确认" ? "待确认" : result.needsRd ? "是" : "否"}</dd>
        </div>
        {"additionalTags" in result && (
          <div className="grid grid-cols-[110px_1fr] gap-3">
            <dt className="text-slate-500">补充标签</dt>
            <dd>
              {result.additionalTags.length > 0
                ? result.additionalTags.join("、")
                : "无"}
            </dd>
          </div>
        )}
        {"summary" in result && (
          <>
            <div className="grid grid-cols-[110px_1fr] gap-3">
              <dt className="text-slate-500">AI分析结果</dt>
              <dd>{result.summary}</dd>
            </div>
            <div className="grid grid-cols-[110px_1fr] gap-3">
              <dt className="text-slate-500">处理建议</dt>
              <dd>{result.suggestion}</dd>
            </div>
            <div className="grid grid-cols-[110px_1fr] gap-3">
              <dt className="text-slate-500">判断依据</dt>
              <dd>{result.reasoning}</dd>
            </div>
          </>
        )}
        </dl>
      ) : (
        <p className="mt-3 text-sm leading-6 text-slate-500">尚未完成人工复核</p>
      )}
    </section>
  );
}

function CreateIterationModal({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (iteration: PromptIteration) => void;
}) {
  const [version, setVersion] = useState("");
  const [description, setDescription] = useState("");
  const [changes, setChanges] = useState("");
  const [evaluationStatus, setEvaluationStatus] =
    useState<EvaluationStatus>("待评测");
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function submit() {
    if (!version.trim() || !description.trim() || !changes.trim()) {
      setShowErrors(true);
      return;
    }

    onSave({
      id: `prompt-${Date.now()}`,
      version: version.trim(),
      updatedAt: new Date().toISOString(),
      description: description.trim(),
      changes: changes.trim(),
      evaluationStatus,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 px-5" role="dialog" aria-modal="true" aria-labelledby="create-iteration-title">
      <div className="relative w-full max-w-lg rounded-xl bg-white p-7 shadow-[0_22px_70px_rgba(15,23,42,0.24)]">
        <div className="flex items-center justify-between">
          <h2 id="create-iteration-title" className="text-xl font-bold text-slate-950">
            新建迭代记录
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ×
          </button>
        </div>

        <div className="mt-6 space-y-5">
          <ModalField label="版本号" required missing={showErrors && !version.trim()}>
            <input
              value={version}
              onChange={(event) => setVersion(event.target.value)}
              placeholder="例如 V1.4.0"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
            />
          </ModalField>

          <ModalField label="迭代说明" required missing={showErrors && !description.trim()}>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="h-20 w-full resize-none rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
            />
          </ModalField>

          <ModalField label="主要修改点" required missing={showErrors && !changes.trim()}>
            <textarea
              value={changes}
              onChange={(event) => setChanges(event.target.value)}
              className="h-24 w-full resize-none rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
            />
          </ModalField>

          <ModalField label="评测状态">
            <select
              value={evaluationStatus}
              onChange={(event) => setEvaluationStatus(event.target.value as EvaluationStatus)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
            >
              <option value="基准版本">基准版本</option>
              <option value="待评测">待评测</option>
              <option value="已完成首轮评测">已完成首轮评测</option>
            </select>
          </ModalField>
        </div>

        <div className="mt-7 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-10 min-w-24 rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={submit}
            className="h-10 min-w-24 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}

function ModalField({
  label,
  required = false,
  missing = false,
  children,
}: {
  label: string;
  required?: boolean;
  missing?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </span>
      <span className="mt-2 block">{children}</span>
      {missing && <span className="mt-1 block text-xs text-red-500">请填写{label}</span>}
    </label>
  );
}
