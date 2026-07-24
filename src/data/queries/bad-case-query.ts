import {
  listAnalyses,
  listBadCases,
  listFeedbacks,
  listReviews,
  replaceBadCases,
  saveBadCase,
} from "@/data/repositories/feedbackops-repository";
import type { AnalysisResult, BadCase } from "@/types/feedbackops";

function toAnalysisResult(analysis: ReturnType<typeof listAnalyses>[number]): AnalysisResult {
  return {
    summary: analysis.summary,
    category: analysis.category,
    causeDirection: analysis.causeDirection,
    priority: analysis.priority,
    confidence: analysis.confidence ?? 0.8,
    categoryConfidence: analysis.categoryConfidence ?? analysis.confidence ?? 0.5,
    causeDirectionConfidence:
      analysis.causeDirectionConfidence ?? analysis.confidence ?? 0.5,
    needsRd: analysis.needsRd,
    suggestion: analysis.suggestion,
    reasoning: analysis.reasoning,
  };
}

function getLatestTimestamp(
  initial: string,
  ...candidates: Array<string | undefined>
) {
  return candidates.reduce<string>(
    (latest, timestamp) =>
      timestamp && timestamp > latest ? timestamp : latest,
    initial,
  );
}

export function getBadCasesFromRepositories() {
  const feedbackById = new Map(
    listFeedbacks().map((feedback) => [feedback.id, feedback]),
  );
  const reviewByAnalysisId = new Map(
    listReviews().map((review) => [review.analysisId, review]),
  );
  const existingById = new Map(listBadCases().map((badCase) => [badCase.id, badCase]));

  const badCases = listAnalyses()
    .filter((analysis) => {
      const review = reviewByAnalysisId.get(analysis.id);
      return (
        review?.judgment === "incorrect" ||
        review?.judgment === "partially_correct"
      );
    })
    .map((analysis): BadCase | null => {
      const feedback = feedbackById.get(analysis.feedbackId);
      if (!feedback) return null;

      const review = reviewByAnalysisId.get(analysis.id);
      const id = `badcase-${analysis.id}`;
      const existing = existingById.get(id);
      if (
        !review ||
        (review.judgment !== "incorrect" &&
          review.judgment !== "partially_correct")
      ) {
        return null;
      }

      const createdAt = review.createdAt;
      const updatedAt = getLatestTimestamp(
        createdAt,
        existing?.updatedAt,
        review.updatedAt,
      );

      return {
        id,
        feedbackId: feedback.id,
        analysisId: analysis.id,
        reviewId: review.id,
        originalFeedback: feedback.content,
        originalResult: toAnalysisResult(analysis),
        correctedResult: {
          category: review.correctedCategory,
          priority: review.correctedPriority,
          needsRd: analysis.needsRd,
          additionalTags: review.additionalTags ?? [],
        },
        deviationReason:
          review.note ||
          (review.judgment === "partially_correct"
            ? "人工确认 AI 判断部分正确，未填写人工备注。"
            : "人工已确认 AI 判断错误，未填写人工备注。"),
        promptVersion: analysis.promptVersion,
        generationReason:
          review.judgment === "partially_correct"
            ? "partially_correct"
            : "review_incorrect",
        includedInPromptIteration: existing?.includedInPromptIteration ?? false,
        createdAt,
        updatedAt,
      };
    })
    .filter((badCase): badCase is BadCase => badCase !== null)
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
    );

  const existing = [...existingById.values()].sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
  if (JSON.stringify(existing) !== JSON.stringify(badCases)) {
    replaceBadCases(badCases);
  }

  return badCases;
}

export function setBadCasePromptIteration(id: string, included: boolean) {
  const badCase = listBadCases().find((item) => item.id === id);
  if (!badCase) return null;

  return saveBadCase({
    ...badCase,
    includedInPromptIteration: included,
    updatedAt: new Date().toISOString(),
  });
}
