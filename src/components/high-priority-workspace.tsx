"use client";

import { useEffect, useMemo, useState } from "react";

type FollowUpStatus = "待跟进" | "跟进中" | "已解决";
type FilterStatus = "全部" | FollowUpStatus;

interface HighPriorityProblem {
  id: string;
  category: string;
  summary: string;
  causeDirection: string;
  needsRd: boolean;
  status: FollowUpStatus;
  createdAt: string;
  originalFeedback: string;
  note: string;
}

const filters: FilterStatus[] = ["全部", "待跟进", "跟进中", "已解决"];

const initialProblems: HighPriorityProblem[] = [
  {
    id: "hp-001",
    category: "发布部署/访问",
    summary: "多次部署失败，上线后仍无法正常访问",
    causeDirection: "平台侧",
    needsRd: true,
    status: "待跟进",
    createdAt: "11-06 15:32",
    originalFeedback:
      "平台部署下小程序就用了3000积分；上线之后还需要积分，没有积分打不开；部署多次失败。",
    note: "",
  },
  {
    id: "hp-002",
    category: "计费/积分",
    summary: "任务异常消耗大量积分，用户无法确认扣费原因",
    causeDirection: "平台侧",
    needsRd: true,
    status: "跟进中",
    createdAt: "11-06 14:21",
    originalFeedback: "没有进行新的生成操作，但积分被大量扣除，希望核查消费明细。",
    note: "计费团队正在核对消费流水。",
  },
  {
    id: "hp-003",
    category: "API/外部调用",
    summary: "调用 API 时提示额度不足，但账户仍有可用额度",
    causeDirection: "平台侧",
    needsRd: true,
    status: "待跟进",
    createdAt: "11-06 11:07",
    originalFeedback: "调用 API 一直显示额度不足，但控制台明明还有额度。",
    note: "",
  },
  {
    id: "hp-004",
    category: "工作流/节点配置",
    summary: "图片生成工作流执行成功，但没有返回生成图片",
    causeDirection: "产品侧",
    needsRd: false,
    status: "待跟进",
    createdAt: "11-06 20:11",
    originalFeedback: "图片生成工作流显示运行成功，结果页却看不到图片。",
    note: "",
  },
  {
    id: "hp-005",
    category: "知识库/RAG",
    summary: "知识库检索节点查询表格内容时无法返回结果",
    causeDirection: "数据侧",
    needsRd: true,
    status: "跟进中",
    createdAt: "11-06 16:42",
    originalFeedback: "知识库已经上传表格，但检索节点始终查不到其中的内容。",
    note: "正在复现表格解析问题。",
  },
  {
    id: "hp-006",
    category: "工作流/节点配置",
    summary: "大模型节点显示输出正确，但后续节点接收到空值",
    causeDirection: "产品侧",
    needsRd: true,
    status: "待跟进",
    createdAt: "11-06 17:33",
    originalFeedback: "大模型节点输出预览正常，连接到下一个节点后参数却为空。",
    note: "",
  },
  {
    id: "hp-007",
    category: "API/外部调用",
    summary: "API 试运行正常，发布后调用却持续返回空内容",
    causeDirection: "平台侧",
    needsRd: true,
    status: "已解决",
    createdAt: "11-06 16:21",
    originalFeedback: "同一套参数试运行有结果，发布到线上后 API 返回内容为空。",
    note: "已修复发布环境变量同步异常。",
  },
  {
    id: "hp-008",
    category: "平台稳定性/服务体验",
    summary: "代码节点晚间频繁报错，重试后仍无法恢复",
    causeDirection: "平台侧",
    needsRd: true,
    status: "跟进中",
    createdAt: "11-06 15:11",
    originalFeedback: "代码节点昨晚开始一直报错，多次重试还是失败。",
    note: "已交由稳定性团队排查晚高峰日志。",
  },
];

export function HighPriorityWorkspace() {
  const [problems, setProblems] = useState(initialProblems);
  const [activeFilter, setActiveFilter] = useState<FilterStatus>("全部");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<FollowUpStatus>("待跟进");
  const [draftNote, setDraftNote] = useState("");

  const selectedProblem = problems.find((problem) => problem.id === selectedId) ?? null;

  const visibleProblems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return problems.filter((problem) => {
      const matchesStatus = activeFilter === "全部" || problem.status === activeFilter;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        problem.summary.toLowerCase().includes(normalizedQuery) ||
        problem.category.toLowerCase().includes(normalizedQuery);

      return matchesStatus && matchesQuery;
    });
  }, [activeFilter, problems, query]);

  useEffect(() => {
    if (!selectedProblem) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedId(null);
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedProblem]);

  function openDrawer(problem: HighPriorityProblem) {
    setSelectedId(problem.id);
    setDraftStatus(problem.status);
    setDraftNote(problem.note);
  }

  function closeDrawer() {
    setSelectedId(null);
  }

  function saveChanges() {
    if (!selectedId) return;

    setProblems((currentProblems) =>
      currentProblems.map((problem) =>
        problem.id === selectedId
          ? { ...problem, status: draftStatus, note: draftNote }
          : problem,
      ),
    );
    closeDrawer();
  }

  return (
    <section className="relative left-1/2 w-[calc(100vw-2.5rem)] -translate-x-1/2 md:w-[calc(100vw-19rem)] md:max-w-[1500px]">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
          高优先级问题
        </h1>
        <p className="mt-2 text-base font-medium text-slate-500 sm:text-lg">
          集中查看和跟进 AI 识别出的高优先级用户反馈
        </p>
      </header>

      <div className="mt-8 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-2 gap-3 sm:flex">
          {filters.map((filter) => {
            const isActive = activeFilter === filter;

            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`h-11 min-w-32 rounded-lg border px-5 text-sm font-medium transition ${
                  isActive
                    ? "border-blue-600 bg-white text-blue-600 shadow-[0_4px_12px_rgba(37,99,235,0.14)]"
                    : "border-slate-300 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600"
                }`}
              >
                {filter}
                {filter === "全部" ? ` ${problems.length}` : ""}
              </button>
            );
          })}
        </div>

        <label className="relative block w-full lg:w-72">
          <span className="sr-only">搜索反馈摘要或问题类型</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索反馈摘要或问题类型"
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-4 pr-10 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-slate-400"
          >
            ⌕
          </span>
        </label>
      </div>

      <div className="mt-12 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.025)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] table-fixed text-left">
            <thead className="bg-slate-50 text-sm font-semibold text-slate-500">
              <tr>
                <th className="w-[16%] px-5 py-4">问题类型</th>
                <th className="w-[28%] px-5 py-4">反馈摘要</th>
                <th className="w-[12%] px-5 py-4">归因方向</th>
                <th className="w-[13%] px-5 py-4">是否需要产研</th>
                <th className="w-[12%] px-5 py-4">状态</th>
                <th className="w-[12%] px-5 py-4">创建时间</th>
                <th className="w-[9%] px-5 py-4">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
              {visibleProblems.map((problem) => (
                <tr key={problem.id} className="transition hover:bg-slate-50/70">
                  <td className="truncate px-5 py-4 font-medium" title={problem.category}>
                    {problem.category}
                  </td>
                  <td className="truncate px-5 py-4" title={problem.summary}>
                    {problem.summary}
                  </td>
                  <td className="px-5 py-4">{problem.causeDirection}</td>
                  <td className="px-5 py-4">{problem.needsRd ? "是" : "否"}</td>
                  <td className="px-5 py-4">
                    <StatusBadge status={problem.status} />
                  </td>
                  <td className="whitespace-nowrap px-5 py-4">{problem.createdAt}</td>
                  <td className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => openDrawer(problem)}
                      className="whitespace-nowrap font-medium text-blue-600 hover:text-blue-800"
                    >
                      查看详情
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {visibleProblems.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-sm text-slate-400">
            没有符合条件的高优先级问题
          </div>
        ) : (
          <div className="flex justify-end border-t border-slate-200 px-6 py-4 text-sm text-slate-500">
            共 {visibleProblems.length} 条
          </div>
        )}
      </div>

      {selectedProblem && (
        <ProblemDrawer
          problem={selectedProblem}
          draftStatus={draftStatus}
          draftNote={draftNote}
          onStatusChange={setDraftStatus}
          onNoteChange={setDraftNote}
          onClose={closeDrawer}
          onSave={saveChanges}
        />
      )}
    </section>
  );
}

function ProblemDrawer({
  problem,
  draftStatus,
  draftNote,
  onStatusChange,
  onNoteChange,
  onClose,
  onSave,
}: {
  problem: HighPriorityProblem;
  draftStatus: FollowUpStatus;
  draftNote: string;
  onStatusChange: (status: FollowUpStatus) => void;
  onNoteChange: (note: string) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <button
        type="button"
        aria-label="关闭问题详情"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-slate-950/35"
      />

      <aside className="absolute bottom-0 right-0 top-0 flex w-full max-w-[460px] flex-col bg-white shadow-[-18px_0_45px_rgba(15,23,42,0.16)]">
        <header className="flex items-center justify-between border-b border-slate-200 px-7 py-6">
          <h2 id="drawer-title" className="text-2xl font-bold text-slate-950">
            问题详情
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            ×
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-7 py-6">
          <div className="flex items-center justify-between gap-4 text-sm">
            <StatusBadge status={problem.status} />
            <span className="text-slate-500">创建时间：{problem.createdAt}</span>
          </div>

          <DetailSection title="原始反馈">
            <div className="rounded-xl bg-sky-50 p-4 leading-6 text-slate-700">
              {problem.originalFeedback}
            </div>
          </DetailSection>

          <DetailSection title="AI 反馈摘要">
            <div className="rounded-xl bg-slate-50 p-4 leading-6 text-slate-700">
              {problem.summary}
            </div>
          </DetailSection>

          <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-6">
            <ReadOnlyField label="问题分类" value={problem.category} accent />
            <ReadOnlyField label="归因方向" value={problem.causeDirection} />
            <ReadOnlyField label="是否需要产研" value={problem.needsRd ? "是" : "否"} />
          </div>

          <div className="mt-7 border-t border-slate-200 pt-6">
            <h3 className="text-base font-semibold text-slate-950">跟进信息</h3>

            <label className="mt-4 block">
              <span className="text-sm font-medium text-slate-600">当前状态</span>
              <select
                value={draftStatus}
                onChange={(event) => onStatusChange(event.target.value as FollowUpStatus)}
                className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
              >
                <option value="待跟进">待跟进</option>
                <option value="跟进中">跟进中</option>
                <option value="已解决">已解决</option>
              </select>
            </label>

            <label className="mt-5 block">
              <span className="text-sm font-medium text-slate-600">跟进备注</span>
              <textarea
                value={draftNote}
                onChange={(event) => onNoteChange(event.target.value)}
                aria-label="跟进备注"
                className="mt-2 h-28 w-full resize-none rounded-lg border border-slate-300 bg-white p-3 text-sm leading-6 text-slate-700 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
              />
            </label>
          </div>
        </div>

        <footer className="flex justify-end gap-3 border-t border-slate-200 bg-white px-7 py-5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 min-w-24 rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onSave}
            className="h-10 min-w-24 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white transition hover:bg-blue-700"
          >
            保存
          </button>
        </footer>
      </aside>
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-3 text-sm font-semibold text-slate-950">{title}</h3>
      {children}
    </section>
  );
}

function ReadOnlyField({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className={label === "是否需要产研" ? "col-span-2" : ""}>
      <p className="text-sm font-semibold text-slate-950">{label}</p>
      <span
        className={`mt-2 inline-flex rounded-md px-3 py-1.5 text-sm font-medium ${
          accent ? "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200" : "text-slate-600"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function StatusBadge({ status }: { status: FollowUpStatus }) {
  const styles: Record<FollowUpStatus, string> = {
    待跟进: "bg-amber-100 text-amber-600",
    跟进中: "bg-lime-100 text-lime-700",
    已解决: "bg-slate-200 text-slate-600",
  };

  return (
    <span className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${styles[status]}`}>
      {status}
    </span>
  );
}
