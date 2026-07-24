import type {
  Analysis,
  BadCase,
  Feedback,
  Review,
  ReviewResult,
} from "@/types/feedbackops";
import {
  readCollection,
  upsertRecord,
  writeCollection,
} from "@/data/storage/local-storage";
import { STORAGE_KEYS } from "@/data/storage/storage-keys";

export function listFeedbacks() {
  return readCollection<Feedback>(STORAGE_KEYS.feedbacks);
}

export function getFeedbackById(id: string) {
  return listFeedbacks().find((feedback) => feedback.id === id) ?? null;
}

export function saveFeedback(feedback: Feedback) {
  return upsertRecord(STORAGE_KEYS.feedbacks, feedback);
}

export function listAnalysisResults() {
  const feedbackById = new Map(
    readCollection<Feedback>(STORAGE_KEYS.feedbacks).map((feedback) => [
      feedback.id,
      feedback,
    ]),
  );

  return readCollection<Analysis>(STORAGE_KEYS.analyses).map((analysis) => {
    const confidence =
      typeof analysis.confidence === "number" &&
      analysis.confidence >= 0 &&
      analysis.confidence <= 1
        ? analysis.confidence
        : 0.5;
    const normalizeDimensionConfidence = (value: number | undefined) =>
      typeof value === "number" && value >= 0 && value <= 1
        ? value
        : confidence;

    return {
      ...analysis,
      feedback:
        typeof analysis.feedback === "string" && analysis.feedback.length > 0
          ? analysis.feedback
          : (feedbackById.get(analysis.feedbackId)?.content ?? ""),
      confidence,
      categoryConfidence: normalizeDimensionConfidence(
        analysis.categoryConfidence,
      ),
      causeDirectionConfidence: normalizeDimensionConfidence(
        analysis.causeDirectionConfidence,
      ),
    };
  });
}

export function listAnalyses() {
  return listAnalysisResults();
}

export function getAnalysisById(id: string) {
  return listAnalyses().find((analysis) => analysis.id === id) ?? null;
}

export function listAnalysesByFeedbackId(feedbackId: string) {
  return listAnalyses().filter((analysis) => analysis.feedbackId === feedbackId);
}

export function saveAnalysis(analysis: Analysis) {
  return upsertRecord(STORAGE_KEYS.analyses, analysis);
}

export function listReviews() {
  return readCollection<Review>(STORAGE_KEYS.reviews);
}

export function getReviewByAnalysisId(analysisId: string) {
  return listReviews().find((review) => review.analysisId === analysisId) ?? null;
}

export function saveReview(review: Review) {
  return upsertRecord(STORAGE_KEYS.reviews, review);
}

export function listReviewResults() {
  const storedResults = readCollection<ReviewResult>(STORAGE_KEYS.reviewResults);
  const storedReviewIds = new Set(
    storedResults.map((result) => result.reviewId),
  );
  const analysisById = new Map(
    listAnalysisResults().map((analysis) => [analysis.id, analysis]),
  );
  const migratedResults = listReviews()
    .filter((review) => !storedReviewIds.has(review.id))
    .map((review): ReviewResult | null => {
      const analysis = analysisById.get(review.analysisId);
      if (!analysis) return null;

      return {
        id: `review-result-${review.id}`,
        reviewId: review.id,
        feedbackId: review.feedbackId,
        analysisId: review.analysisId,
        originalFeedback: analysis.feedback,
        aiCategory: analysis.category,
        aiCauseDirection: analysis.causeDirection,
        aiPriority: analysis.priority,
        aiConfidence: analysis.confidence,
        humanCategory: review.correctedCategory,
        humanPriority: review.correctedPriority,
        judgment: review.judgment,
        humanNote: review.note,
        reviewedAt: review.updatedAt,
      };
    })
    .filter((result): result is ReviewResult => result !== null);

  if (migratedResults.length > 0) {
    writeCollection(STORAGE_KEYS.reviewResults, [
      ...storedResults,
      ...migratedResults,
    ]);
  }

  return [...storedResults, ...migratedResults];
}

export function saveReviewResult(reviewResult: ReviewResult) {
  return upsertRecord(STORAGE_KEYS.reviewResults, reviewResult);
}

export function listBadCases() {
  return readCollection<BadCase>(STORAGE_KEYS.badCases);
}

export function saveBadCase(badCase: BadCase) {
  return upsertRecord(STORAGE_KEYS.badCases, badCase);
}

export function replaceBadCases(badCases: BadCase[]) {
  writeCollection(STORAGE_KEYS.badCases, badCases);
  return badCases;
}
