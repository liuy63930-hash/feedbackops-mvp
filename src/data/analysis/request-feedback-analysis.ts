import type { Analysis, Feedback } from "@/types/feedbackops";

interface AnalysisApiResponse {
  analysis?: Analysis;
  error?: string;
}

export async function requestFeedbackAnalysis(feedback: Feedback): Promise<Analysis> {
  const response = await fetch("/api/analysis", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      feedbackId: feedback.id,
      content: feedback.content,
    }),
  });

  const payload = (await response.json()) as AnalysisApiResponse;

  if (!response.ok || !payload.analysis) {
    throw new Error(payload.error || "分析服务暂时不可用，请稍后重试。");
  }

  return payload.analysis;
}
