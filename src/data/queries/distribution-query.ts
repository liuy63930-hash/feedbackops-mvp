import { categoryDefinitions } from "@/components/distribution/distribution-data";
import { listAnalysisResults } from "@/data/repositories/feedbackops-repository";
import type { Analysis, Category } from "@/types/feedbackops";

export interface DistributionCategoryStat {
  name: Category;
  color: string;
  value: number;
  percentage: number;
}

export interface DistributionTrendSeries {
  name: Category;
  color: string;
  data: number[];
}

export interface FrequentIssue {
  label: string;
  category: Category;
  count: number;
}

export interface DistributionSnapshot {
  total: number;
  categoryStats: DistributionCategoryStat[];
  dates: string[];
  trendSeries: DistributionTrendSeries[];
  topIssues: FrequentIssue[];
  changeExplanation: string;
}

const topicRules: Array<{
  category: Category;
  keywords: string[];
  label: string;
}> = [
  { category: "发布部署/访问", keywords: ["部署失败", "发布失败", "无法访问", "打不开"], label: "发布或部署失败，发布后无法正常访问" },
  { category: "工作流/节点配置", keywords: ["节点", "输出为空", "循环", "选择器", "变量"], label: "工作流节点报错、输出或变量传递异常" },
  { category: "API/外部调用", keywords: ["API", "api", "webhook", "返回结果为空"], label: "API或外部调用失败、返回结果异常" },
  { category: "代码/参数", keywords: ["代码", "参数", "args", "沙箱"], label: "代码节点报错或参数获取异常" },
  { category: "知识库/RAG", keywords: ["知识库", "RAG", "rag", "检索"], label: "知识库检索或RAG召回结果异常" },
  { category: "计费/积分", keywords: ["积分", "额度", "扣费"], label: "积分消耗、额度不足或扣费异常" },
  { category: "模板/新手引导", keywords: ["模板", "找不到", "在哪", "怎么发布"], label: "模板能力或新手操作入口不清晰" },
  { category: "插件/工具", keywords: ["插件", "工具"], label: "插件或工具返回结果不符合预期" },
  { category: "平台稳定性/服务体验", keywords: ["失败", "异常", "客服", "清空"], label: "平台服务异常或用户体验问题" },
];

function toDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return year && month && day ? `${year}-${month}-${day}` : null;
}

function buildDateRange(latestDateKey: string) {
  const latest = new Date(`${latestDateKey}T00:00:00Z`);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(latest);
    date.setUTCDate(latest.getUTCDate() - (6 - index));
    return date.toISOString().slice(0, 10);
  });
}

function getTopicLabel(analysis: Analysis) {
  return (
    topicRules.find(
      (rule) =>
        rule.category === analysis.category &&
        rule.keywords.some((keyword) => analysis.summary.includes(keyword)),
    )?.label ?? `${analysis.category}相关问题`
  );
}

export function getDistributionSnapshot(): DistributionSnapshot {
  const analyses = listAnalysisResults();
  const classifiedCategoryNames = new Set(
    categoryDefinitions.map((definition) => definition.name),
  );
  const classifiedAnalyses = analyses.filter((analysis) =>
    classifiedCategoryNames.has(analysis.category),
  );

  const categoryStats = categoryDefinitions
    .map((definition) => {
      const value = classifiedAnalyses.filter(
        (analysis) => analysis.category === definition.name,
      ).length;
      return {
        ...definition,
        value,
        percentage:
          classifiedAnalyses.length === 0
            ? 0
            : Number(((value / classifiedAnalyses.length) * 100).toFixed(1)),
      };
    })
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);

  const datedAnalyses = classifiedAnalyses
    .map((analysis) => ({
      analysis,
      dateKey: toDateKey(analysis.createdAt),
    }))
    .filter((item): item is { analysis: Analysis; dateKey: string } => Boolean(item.dateKey));

  const latestDateKey = datedAnalyses
    .map((item) => item.dateKey)
    .sort((a, b) => b.localeCompare(a))[0] ?? toDateKey(new Date().toISOString())!;
  const dates = buildDateRange(latestDateKey);
  const trendCategories = categoryStats.slice(0, 5);
  const trendSeries = trendCategories.map((category) => ({
    name: category.name,
    color: category.color,
    data: dates.map(
      (date) =>
        datedAnalyses.filter(
          (item) => item.dateKey === date && item.analysis.category === category.name,
        ).length,
    ),
  }));

  const issueGroups = new Map<string, FrequentIssue>();
  classifiedAnalyses.forEach((analysis) => {
    const label = getTopicLabel(analysis);
    const key = `${analysis.category}\u0000${label}`;
    const current = issueGroups.get(key);
    issueGroups.set(key, {
      label,
      category: analysis.category,
      count: (current?.count ?? 0) + 1,
    });
  });
  const topIssues = [...issueGroups.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "zh-CN"))
    .slice(0, 5);

  const latestDayCount = datedAnalyses.filter((item) => item.dateKey === dates[6]).length;
  const previousDayCount = datedAnalyses.filter((item) => item.dateKey === dates[5]).length;
  const movement =
    latestDayCount > previousDayCount
      ? `较前一日增加${latestDayCount - previousDayCount}条`
      : latestDayCount < previousDayCount
        ? `较前一日减少${previousDayCount - latestDayCount}条`
        : "与前一日持平";
  const leadingCategories = categoryStats
    .slice(0, 3)
    .map((item) => `${item.name}（${item.percentage}%）`)
    .join("、");
  const changeExplanation =
    classifiedAnalyses.length === 0
      ? "当前暂无已保存的分析数据，完成反馈分析后将自动生成问题变化说明。"
      : `当前共统计${classifiedAnalyses.length}条已确认分类分析，问题主要集中在${leadingCategories}。最新业务日期为${dates[6]}，当日新增${latestDayCount}条，${movement}。建议优先关注占比最高的问题类型及近7天持续出现的高频主题。`;

  return {
    total: classifiedAnalyses.length,
    categoryStats,
    dates,
    trendSeries,
    topIssues,
    changeExplanation,
  };
}
