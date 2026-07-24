import { listAnalysisResults } from "@/data/repositories/feedbackops-repository";
import type { Analysis, Category } from "@/types/feedbackops";

export interface ReportTopIssue {
  rank: number;
  issue: string;
  category: Category;
  count: number;
  percentage: number;
  weeklyChange: number | null;
  faqSuggestion: string;
  productSuggestion: string;
}

export interface ReportRdFollowUp {
  category: Category;
  pendingCount: number;
  percentage: number;
}

export interface ReportSnapshot {
  periodStart: string;
  periodEnd: string;
  totalFeedback: number;
  coreInsight: string;
  topIssues: ReportTopIssue[];
  rdFollowUps: ReportRdFollowUp[];
}

const SHANGHAI_TIME_ZONE = "Asia/Shanghai";
const priorityWeight = { 高: 3, 中: 2, 低: 1, 待确认: 0 } as const;

const topicRules: Record<Category, Array<{ label: string; keywords: string[] }>> = {
  "工作流/节点配置": [
    { label: "工作流节点报错、输出或变量传递异常", keywords: ["节点", "工作流", "输出", "变量", "条件"] },
  ],
  "API/外部调用": [
    { label: "API 调用失败、返回异常或额度问题", keywords: ["API", "接口", "调用", "返回", "额度"] },
  ],
  "知识库/RAG": [
    { label: "知识库检索、召回或内容识别异常", keywords: ["知识库", "RAG", "检索", "召回", "识别"] },
  ],
  "代码/参数": [
    { label: "代码节点报错或参数获取异常", keywords: ["代码", "参数", "沙箱", "变量"] },
  ],
  "插件/工具": [
    { label: "插件安装、调用或工具运行异常", keywords: ["插件", "工具", "安装", "调用"] },
  ],
  "发布部署/访问": [
    { label: "发布部署失败或发布后无法访问", keywords: ["发布", "部署", "访问", "链接", "打不开"] },
  ],
  "计费/积分": [
    { label: "积分消耗、扣费或额度异常", keywords: ["积分", "计费", "扣费", "额度", "充值"] },
  ],
  "模板/新手引导": [
    { label: "模板使用或新手操作路径不清晰", keywords: ["模板", "新手", "入口", "教程", "怎么"] },
  ],
  "平台稳定性/服务体验": [
    { label: "平台报错、卡顿或服务体验异常", keywords: ["报错", "异常", "卡顿", "失败", "服务"] },
  ],
  待确认分类: [],
};

function toShanghaiDateKey(value: string | number | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHANGHAI_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDateKey(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function roundPercentage(count: number, total: number) {
  return total === 0 ? 0 : Number(((count / total) * 100).toFixed(1));
}

function inPeriod(analysis: Analysis, start: string, end: string) {
  const dateKey = toShanghaiDateKey(analysis.createdAt);
  return dateKey >= start && dateKey <= end;
}

function pickRepresentative(items: Analysis[]) {
  return [...items].sort(
    (left, right) =>
      priorityWeight[right.priority] - priorityWeight[left.priority] ||
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  )[0];
}

function getTopic(category: Category, items: Analysis[]) {
  const combinedSummaries = items.map((item) => item.summary).join(" ");
  const rankedRules = topicRules[category]
    .map((rule) => ({
      ...rule,
      score: rule.keywords.reduce(
        (total, keyword) => total + (combinedSummaries.match(new RegExp(keyword, "gi"))?.length ?? 0),
        0,
      ),
    }))
    .sort((left, right) => right.score - left.score);

  return rankedRules[0]?.score > 0 ? rankedRules[0].label : `${category}相关问题`;
}

function buildProductSuggestion(representative: Analysis) {
  const suggestion = representative.suggestion.trim().replace(/[。；;]+$/, "");
  const reasonFocus = representative.reasoning
    .trim()
    .split(/[。；;\n]/)[0]
    ?.slice(0, 42);

  if (!reasonFocus) return `${suggestion}。`;
  return `${suggestion}；同时围绕“${reasonFocus}”补充可定位的异常提示和处理路径。`;
}

function groupByCategory(analyses: Analysis[]) {
  const groups = new Map<Category, Analysis[]>();
  analyses.forEach((analysis) => {
    const current = groups.get(analysis.category) ?? [];
    current.push(analysis);
    groups.set(analysis.category, current);
  });
  return groups;
}

function groupByTopic(analyses: Analysis[]) {
  const groups = new Map<string, { category: Category; topic: string; items: Analysis[] }>();
  analyses.forEach((analysis) => {
    const topic = getTopic(analysis.category, [analysis]);
    const key = `${analysis.category}\u0000${topic}`;
    const current = groups.get(key) ?? { category: analysis.category, topic, items: [] };
    current.items.push(analysis);
    groups.set(key, current);
  });
  return groups;
}

export function getReportSnapshot(): ReportSnapshot {
  const analyses = listAnalysisResults();
  const validDates = analyses
    .map((analysis) => toShanghaiDateKey(analysis.createdAt))
    .filter(Boolean)
    .sort();
  const periodEnd = validDates.at(-1) ?? toShanghaiDateKey(new Date());
  const periodStart = shiftDateKey(periodEnd, -6);
  const previousStart = shiftDateKey(periodStart, -7);
  const previousEnd = shiftDateKey(periodStart, -1);
  const currentAnalyses = analyses.filter((analysis) => inPeriod(analysis, periodStart, periodEnd));
  const previousAnalyses = analyses.filter((analysis) => inPeriod(analysis, previousStart, previousEnd));
  const currentGroups = groupByCategory(currentAnalyses);
  const currentTopicGroups = groupByTopic(currentAnalyses);
  const previousTopicGroups = groupByTopic(previousAnalyses);

  const topIssues = [...currentTopicGroups.entries()]
    .sort(
      ([leftKey, leftGroup], [rightKey, rightGroup]) =>
        rightGroup.items.length - leftGroup.items.length || leftKey.localeCompare(rightKey, "zh-CN"),
    )
    .slice(0, 3)
    .map(([key, { category, topic, items }], index): ReportTopIssue => {
      const previousCount = previousTopicGroups.get(key)?.items.length ?? 0;
      const representative = pickRepresentative(items);

      return {
        rank: index + 1,
        issue: topic,
        category,
        count: items.length,
        percentage: roundPercentage(items.length, currentAnalyses.length),
        weeklyChange:
          previousCount === 0
            ? null
            : Number((((items.length - previousCount) / previousCount) * 100).toFixed(1)),
        faqSuggestion: `《${topic}：常见原因与排查步骤》`,
        productSuggestion: buildProductSuggestion(representative),
      };
    });

  const categoryLeaders = [...currentGroups.entries()]
    .sort(
      ([leftCategory, leftItems], [rightCategory, rightItems]) =>
        rightItems.length - leftItems.length || leftCategory.localeCompare(rightCategory, "zh-CN"),
    )
    .slice(0, 3)
    .map(([category, items]) => ({
      category,
      percentage: roundPercentage(items.length, currentAnalyses.length),
    }));
  const topShare = Number(
    categoryLeaders.reduce((total, item) => total + item.percentage, 0).toFixed(1),
  );
  const coreInsight =
    topIssues.length === 0
      ? "当前周期暂无已保存的分析结果，完成反馈分析后将自动生成核心结论。"
      : `当前周期共分析${currentAnalyses.length.toLocaleString("zh-CN")}条反馈。${categoryLeaders
          .map((item) => `${item.category}占比${item.percentage}%`)
          .join("；")}。前三类问题合计占比${topShare}%，当前最高频具体问题为“${topIssues[0].issue}”，建议优先结合该类分析中的判断依据和处理建议推进优化。`;

  const rdAnalyses = currentAnalyses.filter(
    (analysis) => analysis.priority === "高" && analysis.needsRd === true,
  );
  const rdFollowUps = [...groupByCategory(rdAnalyses).entries()]
    .map(([category, items]) => ({
      category,
      pendingCount: items.length,
      percentage: roundPercentage(items.length, rdAnalyses.length),
    }))
    .sort(
      (left, right) =>
        right.pendingCount - left.pendingCount || left.category.localeCompare(right.category, "zh-CN"),
    );

  return {
    periodStart,
    periodEnd,
    totalFeedback: currentAnalyses.length,
    coreInsight,
    topIssues,
    rdFollowUps,
  };
}
