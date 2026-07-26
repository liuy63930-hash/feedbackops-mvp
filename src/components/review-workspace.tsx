"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getReviewWorkspaceSnapshot,
  type ReviewRecordView,
  type ReviewTaskView,
} from "@/data/queries/review-query";
import {
  getReviewByAnalysisId,
  saveReview,
  saveReviewResult,
} from "@/data/repositories/feedbackops-repository";
import { getBadCasesFromRepositories } from "@/data/queries/bad-case-query";
import type {
  Category,
  Priority,
  Review,
  ReviewJudgment,
  ReviewResult,
} from "@/types/feedbackops";

type ReviewTab = "pending" | "records";
type ReviewTask = ReviewTaskView;

interface ReviewDraft {
  judgment: ReviewJudgment;
  category: Category | "";
  priority: Priority | "";
  additionalTags: Category[];
  note: string;
}

interface ValidationErrors {
  category?: string;
  priority?: string;
  note?: string;
}

interface ModalState {
  message: string;
}

const categories = [
  "工作流/节点配置",
  "API/外部调用",
  "知识库/RAG",
  "代码/参数",
  "插件/工具",
  "发布部署/访问",
  "计费/积分",
  "模板/新手引导",
  "平台稳定性/服务体验",
] as const;

export function ReviewWorkspace() {
  const [activeTab, setActiveTab] = useState<ReviewTab>("pending");
  const [pendingTasks, setPendingTasks] = useState<ReviewTask[]>([]);
  const [reviewRecords, setReviewRecords] = useState<ReviewRecordView[]>([]);
  const [selectedTask, setSelectedTask] = useState<ReviewTask | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const highPriorityCount = pendingTasks.filter(
    (task) => task.priority === "高",
  ).length;
  const lowConfidenceCount = pendingTasks.filter(
    (task) => task.confidence < 0.7,
  ).length;
  const pendingConfirmationCount = pendingTasks.filter(
    (task) =>
      task.category === "待确认分类" ||
      task.causeDirection === "待确认" ||
      task.needsRd === "待确认",
  ).length;

  useEffect(() => {
    const refresh = () => {
      const snapshot = getReviewWorkspaceSnapshot();
      setPendingTasks(snapshot.pendingTasks);
      setReviewRecords(snapshot.records);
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

  function refreshWorkspace() {
    const snapshot = getReviewWorkspaceSnapshot();
    setPendingTasks(snapshot.pendingTasks);
    setReviewRecords(snapshot.records);
  }

  function handleTabChange(tab: ReviewTab) {
    setActiveTab(tab);
    setSelectedTask(null);
  }

  function handleSave(task: ReviewTask, draft: ReviewDraft) {
    const existingReview = getReviewByAnalysisId(task.analysisId);
    const now = new Date().toISOString();
    const review: Review = {
      id: existingReview?.id ?? `review-${task.analysisId}`,
      feedbackId: task.feedbackId,
      analysisId: task.analysisId,
      judgment: draft.judgment,
      correctedCategory: draft.category || task.category,
      correctedPriority: draft.priority || task.priority,
      additionalTags: draft.additionalTags,
      note: draft.note.trim(),
      createdAt: existingReview?.createdAt ?? now,
      updatedAt: now,
    };
    saveReview(review);
    const reviewResult: ReviewResult = {
      id: `review-result-${review.id}`,
      reviewId: review.id,
      feedbackId: task.feedbackId,
      analysisId: task.analysisId,
      originalFeedback: task.originalFeedback,
      aiCategory: task.category,
      aiCauseDirection: task.causeDirection,
      aiPriority: task.priority,
      aiConfidence: task.confidence,
      humanCategory: review.correctedCategory,
      humanPriority: review.correctedPriority,
      judgment: review.judgment,
      humanNote: review.note,
      reviewedAt: now,
    };
    saveReviewResult(reviewResult);
    getBadCasesFromRepositories();
    refreshWorkspace();
    setSelectedTask(null);

    setModal({
      message:
        draft.judgment === "incorrect" || draft.judgment === "partially_correct"
          ? "已保存并沉淀至 Bad Case 池"
          : "复核结果已保存",
    });
  }

  return (
    <section className="relative left-1/2 flex min-h-[calc(100vh-5rem)] w-[calc(100vw-2.5rem)] -translate-x-1/2 flex-col md:w-[calc(100vw-19rem)] md:max-w-[1500px]">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950">人工复核</h1>
        <p className="mt-1 text-base font-medium text-slate-500">
          对 Agent 输出结果进行人工检查与修正
        </p>
      </header>

      <div className="mt-5 flex flex-col gap-4 border-b border-slate-300 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-end gap-4">
          <TabButton
            active={activeTab === "pending"}
            label="待人工复核"
            count={pendingTasks.length}
            onClick={() => handleTabChange("pending")}
          />
          <TabButton
            active={activeTab === "records"}
            label="复核记录"
            count={reviewRecords.length}
            onClick={() => handleTabChange("records")}
          />
        </div>

        <div className="flex flex-1 items-center justify-end pb-3">
          <p className="text-sm font-medium text-slate-500">
            {activeTab === "pending"
              ? `当前有 ${pendingTasks.length} 条反馈待人工确认（高优问题 ${highPriorityCount} 条，低置信度 ${lowConfidenceCount} 条，待确认问题 ${pendingConfirmationCount} 条）`
              : `共 ${reviewRecords.length} 条已完成人工审核记录`}
          </p>
        </div>
      </div>

      {selectedTask ? (
        <>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => setSelectedTask(null)}
              className="h-9 rounded-md border border-blue-500 bg-white px-4 text-sm font-medium text-blue-600 transition hover:bg-blue-50"
            >
              返回待复核列表
            </button>
          </div>
          <div className="mt-4 grid min-h-[620px] flex-1 gap-5 xl:grid-cols-[0.92fr_1fr_1.2fr]">
          <OriginalFeedbackPanel task={selectedTask} />
          <AgentResultPanel task={selectedTask} />
          <ReviewForm
            key={selectedTask.id}
            task={selectedTask}
            canSkip
            onSkip={() => setSelectedTask(null)}
            onSave={handleSave}
          />
        </div>
        </>
      ) : activeTab === "pending" ? (
        <PendingReviewTable tasks={pendingTasks} onReview={setSelectedTask} />
      ) : (
        <ReviewRecordsTable records={reviewRecords} />
      )}

      <div className="mt-4 rounded-xl border border-blue-100 bg-white px-5 py-3 text-sm text-slate-500">
        <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 text-xs font-bold text-white">
          !
        </span>
        {activeTab === "pending"
          ? "说明：进入人工复核的数据包括高优先级问题、AI 低置信度问题、分类待确认问题、归因待确认问题和产研介入待确认问题；提交后保存为 Review 并从列表移除。"
          : "说明：复核记录用于追踪 AI 判断与人工最终判断的差异。"}
      </div>

      {modal && (
        <SaveResultModal message={modal.message} onClose={() => setModal(null)} />
      )}
    </section>
  );
}

function PendingReviewTable({
  tasks,
  onReview,
}: {
  tasks: ReviewTask[];
  onReview: (task: ReviewTask) => void;
}) {
  return (
    <div className="mt-5 min-h-[620px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.025)]">
      {tasks.length === 0 ? (
        <div className="flex min-h-[620px] items-center justify-center text-sm font-medium text-slate-500">
          暂无待人工复核数据
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] table-fixed text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="w-[25%] px-5 py-4 font-semibold">原始反馈</th>
                <th className="w-[15%] px-5 py-4 font-semibold">AI分类</th>
                <th className="w-[11%] px-5 py-4 font-semibold">AI置信度</th>
                <th className="w-[17%] px-5 py-4 font-semibold">进入原因</th>
                <th className="w-[10%] px-5 py-4 font-semibold">AI优先级</th>
                <th className="w-[14%] px-5 py-4 font-semibold">创建时间</th>
                <th className="w-[8%] px-5 py-4 font-semibold">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-600">
              {tasks.map((task) => (
                <tr key={task.id} className="align-top transition hover:bg-blue-50/40">
                  <td className="px-5 py-5">
                    <p className="line-clamp-3 leading-6">{task.originalFeedback}</p>
                  </td>
                  <td className="px-5 py-5 font-medium text-slate-700">{task.category}</td>
                  <td className="px-5 py-5">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${task.confidence < 0.7 ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"}`}>
                      {Math.round(task.confidence * 100)}%
                    </span>
                  </td>
                  <td className="px-5 py-5">{task.entryReason}</td>
                  <td className="px-5 py-5">
                    <ValuePill color={task.priority === "高" ? "red" : "cyan"}>{task.priority}</ValuePill>
                  </td>
                  <td className="px-5 py-5 text-xs leading-5">{formatDisplayDateTime(task.analysisTime)}</td>
                  <td className="px-5 py-5">
                    <button type="button" onClick={() => onReview(task)} className="font-semibold text-blue-600 hover:text-blue-700">
                      复核
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ReviewRecordsTable({ records }: { records: ReviewRecordView[] }) {
  const judgmentLabels: Record<ReviewJudgment, string> = {
    correct: "一致",
    partially_correct: "部分一致",
    incorrect: "不一致",
  };

  return (
    <div className="mt-5 min-h-[620px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.025)]">
      {records.length === 0 ? (
        <div className="flex min-h-[620px] items-center justify-center text-sm font-medium text-slate-500">暂无复核记录</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] table-fixed text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="w-[23%] px-5 py-4 font-semibold">原始反馈</th>
                <th className="w-[19%] px-5 py-4 font-semibold">AI判断</th>
                <th className="w-[17%] px-5 py-4 font-semibold">人工判断</th>
                <th className="w-[10%] px-5 py-4 font-semibold">差异结果</th>
                <th className="w-[19%] px-5 py-4 font-semibold">人工备注</th>
                <th className="w-[12%] px-5 py-4 font-semibold">复核时间</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-600">
              {records.map((record) => (
                <tr key={record.id} className="align-top transition hover:bg-blue-50/40">
                  <td className="px-5 py-5"><p className="line-clamp-3 leading-6">{record.originalFeedback}</p></td>
                  <td className="px-5 py-5 leading-6">
                    <p className="font-medium text-slate-700">{record.aiCategory}</p>
                    <p className="text-xs">
                      {record.aiCauseDirection} · {record.aiPriority} · {Math.round(record.aiConfidence * 100)}%
                    </p>
                  </td>
                  <td className="px-5 py-5 leading-6">
                    <p className="font-medium text-slate-700">{record.humanCategory}</p>
                    <p className="text-xs">优先级：{record.humanPriority}</p>
                  </td>
                  <td className="px-5 py-5">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${record.judgment === "correct" ? "bg-lime-100 text-lime-700" : record.judgment === "partially_correct" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-600"}`}>
                      {judgmentLabels[record.judgment]}
                    </span>
                  </td>
                  <td className="px-5 py-5"><p className="line-clamp-3 leading-6">{record.note || "—"}</p></td>
                  <td className="px-5 py-5 text-xs leading-5">{formatDisplayDateTime(record.reviewedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex h-12 items-center gap-3 px-5 text-base font-semibold transition ${
        active ? "text-blue-600" : "text-slate-700 hover:text-blue-600"
      }`}
    >
      {label}
      <span
        className={`rounded-full px-3 py-1 text-xs ${
          active ? "bg-blue-100 text-blue-600" : "bg-slate-200 text-slate-600"
        }`}
      >
        {count}
      </span>
      {active && <span className="absolute inset-x-0 bottom-0 h-1 bg-blue-600" />}
    </button>
  );
}

function OriginalFeedbackPanel({ task }: { task: ReviewTask }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.025)]">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        <span className="text-blue-600" aria-hidden="true">
          ✉
        </span>
        原始反馈
      </h2>

      <blockquote className="relative mt-5 rounded-xl bg-indigo-50 px-6 py-7 text-base font-medium leading-8 text-slate-700">
        <span className="absolute left-4 top-2 text-3xl font-bold text-blue-600">“</span>
        {task.originalFeedback}
      </blockquote>

      <dl className="mt-6 space-y-4 text-sm">
        <MetaRow label="来源" value={task.feedbackSource} />
        <MetaRow label="分析时间" value={formatDisplayDateTime(task.analysisTime)} />
        <MetaRow label="AI优先级" value={task.priority} pill />
        <MetaRow label="当前状态" value={task.reviewStatus} />
      </dl>
    </article>
  );
}

function MetaRow({
  label,
  value,
  pill = false,
}: {
  label: string;
  value: string;
  pill?: boolean;
}) {
  return (
    <div className="grid grid-cols-[86px_1fr] gap-3">
      <dt className="font-medium text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-700">
        {pill ? (
          <span className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-500">{value}</span>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function AgentResultPanel({ task }: { task: ReviewTask }) {
  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.025)]">
      <header className="flex items-center justify-between bg-indigo-50 px-5 py-5">
        <h2 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
          <span className="text-blue-600" aria-hidden="true">
            ▣
          </span>
          Agent 输出结果
        </h2>
        <span className="text-sm font-medium text-blue-600" aria-disabled="true">
          查看原始输出
        </span>
      </header>

      <div className="p-5">
        <h3 className="text-sm font-semibold text-slate-700">反馈摘要</h3>
        <div className="mt-3 rounded-xl bg-slate-50 p-5 text-sm leading-7 text-slate-700">
          {task.summary}
        </div>

        <dl className="mt-5 divide-y divide-slate-100 text-sm">
          <ResultRow label="问题分类">
            <ValuePill color="lime">{task.category}</ValuePill>
          </ResultRow>
          <ResultRow label="AI归因">
            <span className="max-w-64 text-right text-xs leading-5 text-slate-600">
              {task.reasoning}
            </span>
          </ResultRow>
          <ResultRow label="优先级">
            <ValuePill color="red">{task.priority}</ValuePill>
          </ResultRow>
          <ResultRow label="AI置信度">
            <ValuePill color={task.confidence < 0.7 ? "red" : "cyan"}>
              {Math.round(task.confidence * 100)}%
            </ValuePill>
          </ResultRow>
          <ResultRow label="是否需要产研处理">
            <ValuePill color={task.needsRd === "待确认" ? "cyan" : "lime"}>
              {task.needsRd === "待确认" ? "待确认" : task.needsRd ? "是" : "否"}
            </ValuePill>
          </ResultRow>
        </dl>

        <h3 className="mt-5 text-sm font-semibold text-slate-700">处理建议</h3>
        <div className="mt-3 rounded-lg bg-indigo-50 p-4 text-sm leading-6 text-slate-700">
          {task.suggestion}
        </div>
      </div>
    </article>
  );
}

function formatDisplayDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function ResultRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-4 py-4">
      <dt className="font-medium text-slate-600">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ValuePill({
  color,
  children,
}: {
  color: "lime" | "cyan" | "red";
  children: React.ReactNode;
}) {
  const styles = {
    lime: "bg-lime-100 text-lime-700",
    cyan: "bg-cyan-100 text-cyan-700",
    red: "bg-red-100 text-red-600",
  } as const;

  return (
    <span className={`inline-flex rounded-md px-3 py-1 text-xs font-semibold ${styles[color]}`}>
      {children}
    </span>
  );
}

function ReviewForm({
  task,
  canSkip,
  onSkip,
  onSave,
}: {
  task: ReviewTask;
  canSkip: boolean;
  onSkip: () => void;
  onSave: (task: ReviewTask, draft: ReviewDraft) => void;
}) {
  const initialDraft = useMemo<ReviewDraft>(
    () => ({
      judgment: "correct",
      category: task.category,
      priority: task.priority,
      additionalTags: [],
      note: "",
    }),
    [task],
  );
  const [draft, setDraft] = useState(initialDraft);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const requiresCorrection = draft.judgment !== "correct";

  function updateDraft<K extends keyof ReviewDraft>(key: K, value: ReviewDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function toggleAdditionalTag(category: Category) {
    setDraft((current) => ({
      ...current,
      additionalTags: current.additionalTags.includes(category)
        ? current.additionalTags.filter((tag) => tag !== category)
        : [...current.additionalTags, category],
    }));
  }

  function submitReview() {
    const nextErrors: ValidationErrors = {};

    if (requiresCorrection) {
      if (!draft.category) nextErrors.category = "请选择问题分类";
      if (!draft.priority) nextErrors.priority = "请选择优先级";
      if (!draft.note.trim()) nextErrors.note = "请填写修正备注";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    onSave(task, draft);
  }

  return (
    <article className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.025)]">
      <header className="flex items-center justify-between bg-blue-50 px-6 py-5">
        <h2 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
          <span className="text-blue-600" aria-hidden="true">
            ✎
          </span>
          人工复核与修正
        </h2>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            1. 是否同意 Agent 输出结果
          </legend>
          <div className="mt-3 flex flex-wrap gap-x-7 gap-y-2">
            <RadioOption
              label="正确"
              checked={draft.judgment === "correct"}
              onChange={() => updateDraft("judgment", "correct")}
            />
            <RadioOption
              label="部分正确"
              checked={draft.judgment === "partially_correct"}
              onChange={() => updateDraft("judgment", "partially_correct")}
            />
            <RadioOption
              label="错误"
              checked={draft.judgment === "incorrect"}
              onChange={() => updateDraft("judgment", "incorrect")}
            />
          </div>
        </fieldset>

        <FormField
          label="2. 人工修正问题分类"
          required={requiresCorrection}
          error={errors.category}
        >
          <select
            value={draft.category}
            disabled={!requiresCorrection}
            onChange={(event) =>
              updateDraft("category", event.target.value as Category | "")
            }
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
          >
            <option value="">请选择问题分类</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="3. 补充标签（多选）" required={false}>
          <div className="grid gap-2 sm:grid-cols-2">
            {categories.map((category) => (
              <CheckboxOption
                key={category}
                label={category}
                checked={draft.additionalTags.includes(category)}
                onChange={() => toggleAdditionalTag(category)}
              />
            ))}
          </div>
        </FormField>

        <FormField
          label="4. 人工修正优先级"
          required={requiresCorrection}
          error={errors.priority}
        >
          <div className="flex flex-wrap gap-6">
            {(["高", "中", "低"] as Priority[]).map((priority) => (
              <RadioOption
                key={priority}
                label={priority}
                checked={draft.priority === priority}
                disabled={!requiresCorrection}
                onChange={() => updateDraft("priority", priority)}
              />
            ))}
          </div>
        </FormField>

        <FormField label="5. 人工备注" required={requiresCorrection} error={errors.note}>
          <div className="relative">
            <textarea
              value={draft.note}
              maxLength={500}
              onChange={(event) => updateDraft("note", event.target.value)}
              placeholder="请输入人工复核备注"
              className="h-28 w-full resize-none rounded-lg border border-slate-300 bg-white p-3 pb-7 text-sm leading-6 text-slate-700 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
            />
            <span className="absolute bottom-2 right-3 text-xs text-slate-400">
              {draft.note.length}/500
            </span>
          </div>
        </FormField>
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-blue-100 bg-blue-50 px-6 py-4">
        <button
          type="button"
          disabled={!canSkip}
          onClick={onSkip}
          className="h-10 min-w-24 rounded-lg border border-blue-500 bg-white px-5 text-sm font-medium text-blue-600 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          跳过
        </button>
        <button
          type="button"
          onClick={submitReview}
          className="min-h-10 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
        >
          保存并下一条
        </button>
      </footer>
    </article>
  );
}

function FormField({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-5">
      <p className="text-sm font-semibold text-slate-800">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </p>
      <div className="mt-2">{children}</div>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}

function RadioOption({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <label
      className={`inline-flex items-center gap-2 text-sm ${
        disabled ? "cursor-not-allowed text-slate-400" : "cursor-pointer text-slate-700"
      }`}
    >
      <input
        type="radio"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="h-4 w-4 accent-blue-600"
      />
      {label}
    </label>
  );
}

function CheckboxOption({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:border-blue-300 hover:bg-blue-50">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 rounded accent-blue-600"
      />
      {label}
    </label>
  );
}

function SaveResultModal({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/75 px-5" role="dialog" aria-modal="true" aria-labelledby="save-result-title">
      <div className="relative w-full max-w-md border border-slate-300 bg-white px-8 py-9 shadow-[0_18px_55px_rgba(15,23,42,0.16)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭消息提示"
          className="absolute right-4 top-3 text-3xl leading-none text-slate-900 hover:text-blue-600"
        >
          ×
        </button>
        <p id="save-result-title" className="mt-7 text-center text-lg font-semibold text-slate-950">
          {message}
        </p>
        <div className="mt-8 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 min-w-24 rounded-md bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700"
          >
            确定
          </button>
        </div>
      </div>
    </div>
  );
}
