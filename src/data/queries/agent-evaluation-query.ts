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

  const classificationMatched = reviewResults.filter(
    (result) => result.aiCategory === result.humanCategory,
  ).length;
  const priorityMatched = reviewResults.filter(
    (result) => result.aiPriority === result.humanPriority,
  ).length;
  const overallMatched = reviewResults.filter(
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
      reviewResults.length,
    ),
    priorityAccuracy: calculateAccuracy(priorityMatched, reviewResults.length),
    overallAccuracy: calculateAccuracy(overallMatched, reviewResults.length),
    evaluatedAt: latestReviewedAt?.slice(0, 10) ?? null,
    sampleSize: reviewResults.length,
  };
}
