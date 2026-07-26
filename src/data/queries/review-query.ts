import {
  listAnalysisResults,
  listReviewResults,
} from "@/data/repositories/feedbackops-repository";
import type {
  Category,
  CauseDirection,
  NeedsRd,
  Priority,
  ReviewJudgment,
} from "@/types/feedbackops";

export const LOW_CONFIDENCE_THRESHOLD = 0.7;

export type ReviewEntryReason = string;

export interface ReviewTaskView {
  id: string;
  feedbackId: string;
  analysisId: string;
  originalFeedback: string;
  feedbackSource: string;
  analysisTime: string;
  category: Category;
  causeDirection: CauseDirection;
  priority: Priority;
  confidence: number;
  entryReason: ReviewEntryReason;
  reasoning: string;
  summary: string;
  needsRd: NeedsRd;
  suggestion: string;
  reviewStatus: "待复核";
}

export interface ReviewRecordView {
  id: string;
  originalFeedback: string;
  aiCategory: Category;
  aiCauseDirection: CauseDirection;
  aiPriority: Priority;
  aiConfidence: number;
  humanCategory: Category;
  humanPriority: Priority;
  judgment: ReviewJudgment;
  note: string;
  reviewedAt: string;
}

export interface ReviewWorkspaceSnapshot {
  pendingTasks: ReviewTaskView[];
  records: ReviewRecordView[];
}

function normalizeConfidence(value: number | undefined) {
  return typeof value === "number" && value >= 0 && value <= 1 ? value : 0.8;
}

function getEntryReason(
  category: Category,
  causeDirection: CauseDirection,
  priority: Priority,
  confidence: number,
  needsRd: NeedsRd,
): ReviewEntryReason {
  const reasons: string[] = [];
  if (priority === "高") reasons.push("高优问题");
  if (confidence < LOW_CONFIDENCE_THRESHOLD) reasons.push("低置信度");
  if (category === "待确认分类") reasons.push("待确认分类");
  if (causeDirection === "待确认") reasons.push("归因待确认");
  if (needsRd === "待确认") reasons.push("产研介入待确认");
  return reasons.join(" / ");
}

export function getReviewWorkspaceSnapshot(): ReviewWorkspaceSnapshot {
  const analyses = listAnalysisResults();
  const reviewResults = listReviewResults();
  const reviewedAnalysisIds = new Set(
    reviewResults.map((result) => result.analysisId),
  );
  const manualReviewAnalysisIds = new Set(
    analyses
      .filter((analysis) => {
        const confidence = normalizeConfidence(analysis.confidence);
        return (
          analysis.priority === "高" ||
          confidence < LOW_CONFIDENCE_THRESHOLD ||
          analysis.category === "待确认分类" ||
          analysis.causeDirection === "待确认" ||
          analysis.needsRd === "待确认"
        );
      })
      .map((analysis) => analysis.id),
  );

  const pendingTasks = analyses
    .map((analysis): ReviewTaskView | null => {
      const confidence = normalizeConfidence(analysis.confidence);
      const needsReview =
        analysis.priority === "高" ||
        confidence < LOW_CONFIDENCE_THRESHOLD ||
        analysis.category === "待确认分类" ||
        analysis.causeDirection === "待确认" ||
        analysis.needsRd === "待确认";
      if (reviewedAnalysisIds.has(analysis.id) || !needsReview) {
        return null;
      }

      return {
        id: analysis.id,
        feedbackId: analysis.feedbackId,
        analysisId: analysis.id,
        originalFeedback: analysis.feedback,
        feedbackSource: "AI分析结果",
        analysisTime: analysis.createdAt,
        category: analysis.category,
        causeDirection: analysis.causeDirection,
        priority: analysis.priority,
        confidence,
        entryReason: getEntryReason(
          analysis.category,
          analysis.causeDirection,
          analysis.priority,
          confidence,
          analysis.needsRd,
        ),
        reasoning: analysis.reasoning,
        summary: analysis.summary,
        needsRd: analysis.needsRd,
        suggestion: analysis.suggestion,
        reviewStatus: "待复核",
      };
    })
    .filter((task): task is ReviewTaskView => task !== null)
    .sort(
      (left, right) =>
        new Date(right.analysisTime).getTime() -
        new Date(left.analysisTime).getTime(),
    );

  const records = reviewResults
    .filter((result) => manualReviewAnalysisIds.has(result.analysisId))
    .map((result): ReviewRecordView => ({
      id: result.id,
      originalFeedback: result.originalFeedback,
      aiCategory: result.aiCategory,
      aiCauseDirection: result.aiCauseDirection,
      aiPriority: result.aiPriority,
      aiConfidence: result.aiConfidence,
      humanCategory: result.humanCategory,
      humanPriority: result.humanPriority,
      judgment: result.judgment,
      note: result.humanNote,
      reviewedAt: result.reviewedAt,
    }))
    .sort(
      (left, right) =>
        new Date(right.reviewedAt).getTime() -
        new Date(left.reviewedAt).getTime(),
    );

  return { pendingTasks, records };
}
