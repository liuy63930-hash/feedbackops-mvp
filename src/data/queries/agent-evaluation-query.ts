import { listReviewResults } from "@/data/repositories/feedbackops-repository";

export interface AgentEvaluationData {
  classificationAccuracy: number | null;
  priorityAccuracy: number | null;
  overallAccuracy: number | null;
  evaluatedAt: string | null;
  sampleSize: number;
}

const emptyEvaluation: AgentEvaluationData = {
  classificationAccuracy: null,
  priorityAccuracy: null,
  overallAccuracy: null,
  evaluatedAt: null,
  sampleSize: 0,
};

function calculateAccuracy(matched: number, total: number) {
  return total === 0 ? null : Math.round((matched / total) * 100);
}

export function getAgentEvaluation(): AgentEvaluationData {
  const reviewResults = listReviewResults();
  if (reviewResults.length === 0) return emptyEvaluation;

  const classificationSamples = reviewResults.filter(
    (result) =>
      typeof result.humanCategory === "string" &&
      result.humanCategory.trim().length > 0,
  );
  const prioritySamples = reviewResults.filter(
    (result) =>
      typeof result.humanPriority === "string" &&
      result.humanPriority.trim().length > 0,
  );
  const overallSamples = reviewResults.filter(
    (result) =>
      typeof result.humanCategory === "string" &&
      result.humanCategory.trim().length > 0 &&
      typeof result.humanPriority === "string" &&
      result.humanPriority.trim().length > 0,
  );

  const classificationMatched = classificationSamples.filter(
    (result) => result.aiCategory === result.humanCategory,
  ).length;
  const priorityMatched = prioritySamples.filter(
    (result) => result.aiPriority === result.humanPriority,
  ).length;
  const overallMatched = overallSamples.filter(
    (result) =>
      result.aiCategory === result.humanCategory &&
      result.aiPriority === result.humanPriority,
  ).length;
  const latestReviewedAt = reviewResults
    .map((result) => result.reviewedAt)
    .filter(Boolean)
    .sort((left, right) => right.localeCompare(left))[0];

  return {
    classificationAccuracy: calculateAccuracy(
      classificationMatched,
      classificationSamples.length,
    ),
    priorityAccuracy: calculateAccuracy(priorityMatched, prioritySamples.length),
    overallAccuracy: calculateAccuracy(overallMatched, overallSamples.length),
    evaluatedAt: latestReviewedAt?.slice(0, 10) ?? null,
    sampleSize: reviewResults.length,
  };
}
