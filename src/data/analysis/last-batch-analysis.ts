const LAST_BATCH_ANALYSIS_IDS_KEY =
  "feedbackops-copilot:session:last-batch-analysis-ids";

export function saveLastBatchAnalysisIds(analysisIds: string[]) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(
    LAST_BATCH_ANALYSIS_IDS_KEY,
    JSON.stringify(analysisIds),
  );
}

export function readLastBatchAnalysisIds() {
  if (typeof window === "undefined") return [];

  try {
    const value = JSON.parse(
      window.sessionStorage.getItem(LAST_BATCH_ANALYSIS_IDS_KEY) ?? "[]",
    ) as unknown;
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}
