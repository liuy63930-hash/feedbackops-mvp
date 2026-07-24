import {
  listAnalyses,
  listBadCases,
  listReviews,
  saveReview,
} from "@/data/repositories/feedbackops-repository";
import {
  getBadCasesFromRepositories,
  setBadCasePromptIteration,
} from "@/data/queries/bad-case-query";
import type { Analysis, Category, Priority, Review } from "@/types/feedbackops";

const TEST_REVIEW_PREFIX = "review-test-ai-loop-2026-07-21";
const CORRECT_TARGET = 3;
const INCORRECT_TARGET = 5;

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

export interface AiEvaluationSeedResult {
  reviewsCreated: number;
  correctReviewsTotal: number;
  incorrectReviewsTotal: number;
  badCasesEnsured: number;
  promptIterationsEnsured: number;
}

function getCorrectedCategory(category: Category) {
  const currentIndex = categories.indexOf(category);
  return categories[(currentIndex + 1) % categories.length];
}

function getCorrectedPriority(priority: Priority): Priority {
  return priority === "高" ? "中" : "高";
}

function testTimestamp(index: number) {
  return new Date(Date.UTC(2026, 6, 21, 2, index, 0)).toISOString();
}

function buildCorrectReview(analysis: Analysis, index: number): Review {
  const createdAt = testTimestamp(index);
  return {
    id: `${TEST_REVIEW_PREFIX}-correct-${analysis.id}`,
    feedbackId: analysis.feedbackId,
    analysisId: analysis.id,
    judgment: "correct",
    correctedCategory: analysis.category,
    correctedPriority: analysis.priority,
    additionalTags: [],
    note: "【AI评测闭环测试】人工确认AI分类、优先级和原因判断均正确。",
    createdAt,
    updatedAt: createdAt,
  };
}

function buildIncorrectReview(analysis: Analysis, index: number): Review {
  const correctedCategory = getCorrectedCategory(analysis.category);
  const correctedPriority = getCorrectedPriority(analysis.priority);
  const createdAt = testTimestamp(CORRECT_TARGET + index);

  return {
    id: `${TEST_REVIEW_PREFIX}-incorrect-${analysis.id}`,
    feedbackId: analysis.feedbackId,
    analysisId: analysis.id,
    judgment: "incorrect",
    correctedCategory,
    correctedPriority,
    additionalTags: [],
    note: `【AI评测闭环测试】原AI分类错误：${analysis.category}应修正为${correctedCategory}；原AI优先级错误：${analysis.priority}应修正为${correctedPriority}；原因判断错误：原判断“${analysis.reasoning.slice(0, 72)}”未准确覆盖反馈中的核心影响和责任边界。`,
    createdAt,
    updatedAt: createdAt,
  };
}

export function seedAiEvaluationReviews(): AiEvaluationSeedResult {
  const existingReviews = listReviews();
  const existingTestReviews = existingReviews.filter((review) =>
    review.id.startsWith(TEST_REVIEW_PREFIX),
  );
  const reviewedAnalysisIds = new Set(
    existingReviews.map((review) => review.analysisId),
  );
  const availableAnalyses = listAnalyses()
    .filter((analysis) => !reviewedAnalysisIds.has(analysis.id))
    .sort((left, right) => left.id.localeCompare(right.id));
  const correctExisting = existingTestReviews.filter(
    (review) => review.judgment === "correct",
  ).length;
  const incorrectExisting = existingTestReviews.filter(
    (review) => review.judgment === "incorrect",
  ).length;
  const correctNeeded = Math.max(0, CORRECT_TARGET - correctExisting);
  const incorrectNeeded = Math.max(0, INCORRECT_TARGET - incorrectExisting);
  const correctAnalyses = availableAnalyses.slice(0, correctNeeded);
  const incorrectAnalyses = availableAnalyses.slice(
    correctNeeded,
    correctNeeded + incorrectNeeded,
  );
  const createdReviews = [
    ...correctAnalyses.map((analysis, index) =>
      buildCorrectReview(analysis, correctExisting + index),
    ),
    ...incorrectAnalyses.map((analysis, index) =>
      buildIncorrectReview(analysis, incorrectExisting + index),
    ),
  ];

  createdReviews.forEach(saveReview);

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
    reviewsCreated: createdReviews.length,
    correctReviewsTotal: finalTestReviews.filter(
      (review) => review.judgment === "correct",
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
