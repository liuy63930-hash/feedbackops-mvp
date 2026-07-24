import { generateMockAnalysis } from "@/data/analysis/generate-mock-analysis";
import {
  listAnalyses,
  listFeedbacks,
  saveAnalysis,
  saveFeedback,
} from "@/data/repositories/feedbackops-repository";
import type { Feedback } from "@/types/feedbackops";
import {
  EXCEL_FEEDBACK_IMPORTED_AT,
  EXCEL_FEEDBACK_SOURCE,
  excelFeedbackRows,
} from "./excel-feedback-2026-06";

export interface ExcelImportResult {
  sourceRows: number;
  feedbacksCreated: number;
  analysesCreated: number;
  duplicateFeedbacksSkipped: number;
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

export function importExcelFeedback(): ExcelImportResult {
  const existingFeedbacks = listFeedbacks();
  const existingAnalyses = listAnalyses();
  let feedbacksCreated = 0;
  let analysesCreated = 0;
  let duplicateFeedbacksSkipped = 0;

  for (const row of excelFeedbackRows) {
    const fingerprint = stableHash(`${row.occurredAt}\u0000${row.content}`);
    const stableFeedbackId = `feedback-excel-${fingerprint}`;
    const existingFeedback = existingFeedbacks.find(
      (feedback) =>
        feedback.id === stableFeedbackId ||
        (feedback.content === row.content && feedback.occurredAt === row.occurredAt),
    );

    let feedback: Feedback;
    if (existingFeedback) {
      feedback = existingFeedback;
      duplicateFeedbacksSkipped += 1;
    } else {
      feedback = {
        id: stableFeedbackId,
        content: row.content,
        source: EXCEL_FEEDBACK_SOURCE,
        occurredAt: row.occurredAt,
        createdAt: EXCEL_FEEDBACK_IMPORTED_AT,
      };
      saveFeedback(feedback);
      existingFeedbacks.push(feedback);
      feedbacksCreated += 1;
    }

    const stableAnalysisId = `analysis-excel-${fingerprint}`;
    const analysisExists = existingAnalyses.some(
      (analysis) =>
        analysis.id === stableAnalysisId || analysis.feedbackId === feedback.id,
    );
    if (analysisExists) continue;

    const generated = generateMockAnalysis(feedback);
    const analysis = {
      ...generated,
      id: stableAnalysisId,
      feedbackId: feedback.id,
      createdAt: EXCEL_FEEDBACK_IMPORTED_AT,
    };
    saveAnalysis(analysis);
    existingAnalyses.push(analysis);
    analysesCreated += 1;
  }

  return {
    sourceRows: excelFeedbackRows.length,
    feedbacksCreated,
    analysesCreated,
    duplicateFeedbacksSkipped,
  };
}
