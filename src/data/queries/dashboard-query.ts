import {
  listAnalysisResults,
  listReviewResults,
} from "@/data/repositories/feedbackops-repository";
import { readCollection } from "@/data/storage/local-storage";
import type { Analysis, Category } from "@/types/feedbackops";

const BAD_CASES_KEY = "feedbackops-copilot:v1:bad-cases";
const HIGH_PRIORITY_ISSUES_KEY = "feedbackops-copilot:v1:high-priority-issues";

const categories: Category[] = [
  "工作流/节点配置",
  "API/外部调用",
  "知识库/RAG",
  "代码/参数",
  "插件/工具",
  "发布部署/访问",
  "计费/积分",
  "模板/新手引导",
  "平台稳定性/服务体验",
];

export interface DashboardCategoryStat {
  name: Category;
  value: number;
  percentage: number;
}

export interface DashboardSnapshot {
  feedbackCount: number;
  analysisCount: number;
  badCaseCount: number;
  reviewCount: number;
  reviewAccuracy: number | null;
  highPriorityCount: number;
  categoryStats: DashboardCategoryStat[];
  highPriorityAnalyses: Analysis[];
}

export function getDashboardSnapshot(): DashboardSnapshot {
  const analysisResults = listAnalysisResults();
  const badCases = readCollection<Record<string, unknown>>(BAD_CASES_KEY);
  const reviewResults = listReviewResults();
  const highPriorityIssues = readCollection<Record<string, unknown>>(
    HIGH_PRIORITY_ISSUES_KEY,
  );

  const highPriorityAnalyses = analysisResults.filter((analysis) => analysis.priority === "高");
  const storedAnalysisIds = new Set(
    highPriorityIssues
      .filter((issue) => issue.status !== "已解决")
      .map((issue) => issue.analysisId)
      .filter((id): id is string => typeof id === "string"),
  );
  const listedHighPriorityAnalyses = (
    storedAnalysisIds.size > 0
      ? highPriorityAnalyses.filter((analysis) => storedAnalysisIds.has(analysis.id))
      : highPriorityAnalyses
  )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);
  const classifiedCategories = new Set(categories);
  const classifiedAnalysisResults = analysisResults.filter((analysis) =>
    classifiedCategories.has(analysis.category),
  );

  const categoryCounts = new Map<Category, number>(
    categories.map((category) => [category, 0]),
  );
  classifiedAnalysisResults.forEach((analysis) => {
    categoryCounts.set(analysis.category, (categoryCounts.get(analysis.category) ?? 0) + 1);
  });

  const categoryStats = categories.map((category) => {
    const value = categoryCounts.get(category) ?? 0;
    return {
      name: category,
      value,
      percentage:
        classifiedAnalysisResults.length === 0
          ? 0
          : Number(((value / classifiedAnalysisResults.length) * 100).toFixed(1)),
    };
  });

  const consistentReviewCount = reviewResults.filter(
    (result) =>
      result.aiCategory === result.humanCategory &&
      result.aiPriority === result.humanPriority,
  ).length;

  return {
    feedbackCount: new Set(
      analysisResults.map((analysis) => analysis.feedbackId),
    ).size,
    analysisCount: analysisResults.length,
    badCaseCount: badCases.length,
    reviewCount: reviewResults.length,
    reviewAccuracy:
      reviewResults.length === 0
        ? null
        : Number(
            ((consistentReviewCount / reviewResults.length) * 100).toFixed(1),
          ),
    highPriorityCount: highPriorityAnalyses.length,
    categoryStats,
    highPriorityAnalyses: listedHighPriorityAnalyses,
  };
}
