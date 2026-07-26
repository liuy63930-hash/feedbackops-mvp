import {
  listAnalyses,
  listBadCases,
  listReviewResults,
  listReviews,
} from "@/data/repositories/feedbackops-repository";
import {
  getBadCasesFromRepositories,
  setBadCasePromptIteration,
} from "@/data/queries/bad-case-query";
import { writeCollection } from "@/data/storage/local-storage";
import { STORAGE_KEYS } from "@/data/storage/storage-keys";
import type { Analysis, Category, Priority, Review } from "@/types/feedbackops";

const TEST_REVIEW_PREFIX = "review-test-ai-loop-2026-07-21";
const humanEvaluationOverrides: Array<{
  feedbackIncludes: string;
  category?: Category;
  priority?: Priority;
}> = [
  {
    feedbackIncludes: "官方发布的飞常准插件",
    category: "插件/工具",
  },
  {
    feedbackIncludes: "Doc Maker的create_document插件",
    category: "插件/工具",
  },
  {
    feedbackIncludes: "扣子没有客服",
    priority: "中",
  },
  {
    feedbackIncludes: "四十万积分直接清空",
    priority: "高",
  },
  {
    feedbackIncludes: "调用api到生产环境之后",
    priority: "中",
  },
  {
    feedbackIncludes: "调用Nano Banana一直运行不成功",
    priority: "高",
  },
  {
    feedbackIncludes: "模板商店的模板为啥没有复制功能",
    priority: "中",
  },
  {
    feedbackIncludes: "模板商店的模板都没法复制",
    priority: "中",
  },
  {
    feedbackIncludes: "API playground时返回结果为空",
    priority: "中",
  },
  {
    feedbackIncludes: "大模型输出完全正确，但节点输出为空",
    priority: "中",
  },
];

export interface AiEvaluationSeedResult {
  reviewsCreated: number;
  correctReviewsTotal: number;
  partiallyCorrectReviewsTotal: number;
  incorrectReviewsTotal: number;
  badCasesEnsured: number;
  promptIterationsEnsured: number;
}

function testTimestamp(index: number) {
  return new Date(Date.UTC(2026, 6, 21, 2, index, 0)).toISOString();
}

function getHumanEvaluation(analysis: Analysis) {
  const humanEvaluation = {
    category: analysis.category,
    priority: analysis.priority,
  };

  humanEvaluationOverrides.forEach((override) => {
    if (!analysis.feedback.includes(override.feedbackIncludes)) return;
    if (override.category) humanEvaluation.category = override.category;
    if (override.priority) humanEvaluation.priority = override.priority;
  });

  return humanEvaluation;
}

function buildSeedReview(analysis: Analysis, index: number): Review {
  const createdAt = testTimestamp(index);
  const humanEvaluation = getHumanEvaluation(analysis);
  const categoryMatches = analysis.category === humanEvaluation.category;
  const priorityMatches = analysis.priority === humanEvaluation.priority;
  const judgment =
    categoryMatches && priorityMatches
      ? "correct"
      : categoryMatches || priorityMatches
        ? "partially_correct"
        : "incorrect";

  return {
    id: `${TEST_REVIEW_PREFIX}-${analysis.id}`,
    feedbackId: analysis.feedbackId,
    analysisId: analysis.id,
    judgment,
    correctedCategory: humanEvaluation.category,
    correctedPriority: humanEvaluation.priority,
    additionalTags: [],
    note:
      judgment === "correct"
        ? "【AI评测闭环测试】人工确认AI分类和优先级判断均正确。"
        : `【AI评测闭环测试】人工标注分类为“${humanEvaluation.category}”、优先级为“${humanEvaluation.priority}”；AI分类${categoryMatches ? "正确" : "错误"}，AI优先级${priorityMatches ? "正确" : "错误"}。`,
    createdAt,
    updatedAt: createdAt,
  };
}

export function seedAiEvaluationReviews(): AiEvaluationSeedResult {
  const existingReviews = listReviews();
  const existingReviewResults = listReviewResults();
  const manualReviews = existingReviews.filter(
    (review) => !review.id.startsWith(TEST_REVIEW_PREFIX),
  );
  const manuallyReviewedAnalysisIds = new Set(
    manualReviews.map((review) => review.analysisId),
  );
  const analyses = listAnalyses()
    .sort((left, right) => left.id.localeCompare(right.id));
  const seedReviews = analyses
    .map((analysis, index) =>
      manuallyReviewedAnalysisIds.has(analysis.id)
        ? null
        : buildSeedReview(analysis, index),
    )
    .filter((review): review is Review => review !== null);

  writeCollection(STORAGE_KEYS.reviews, [...manualReviews, ...seedReviews]);
  writeCollection(
    STORAGE_KEYS.reviewResults,
    existingReviewResults.filter(
      (result) => !result.reviewId.startsWith(TEST_REVIEW_PREFIX),
    ),
  );

  const badCases = getBadCasesFromRepositories();
  const incorrectAnalysisIds = new Set(
    listReviews()
      .filter(
        (review) =>
          review.id.startsWith(TEST_REVIEW_PREFIX) &&
          review.judgment === "incorrect",
      )
      .map((review) => review.analysisId),
  );
  badCases
    .filter(
      (badCase) =>
        incorrectAnalysisIds.has(badCase.analysisId) &&
        !badCase.includedInPromptIteration,
    )
    .forEach((badCase) => setBadCasePromptIteration(badCase.id, true));

  const finalTestReviews = listReviews().filter((review) =>
    review.id.startsWith(TEST_REVIEW_PREFIX),
  );
  const finalBadCases = listBadCases().filter((badCase) =>
    incorrectAnalysisIds.has(badCase.analysisId),
  );

  return {
    reviewsCreated: seedReviews.length,
    correctReviewsTotal: finalTestReviews.filter(
      (review) => review.judgment === "correct",
    ).length,
    partiallyCorrectReviewsTotal: finalTestReviews.filter(
      (review) => review.judgment === "partially_correct",
    ).length,
    incorrectReviewsTotal: finalTestReviews.filter(
      (review) => review.judgment === "incorrect",
    ).length,
    badCasesEnsured: finalBadCases.length,
    promptIterationsEnsured: finalBadCases.filter(
      (badCase) => badCase.includedInPromptIteration,
    ).length,
  };
}
