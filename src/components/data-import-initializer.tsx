"use client";

import { useEffect } from "react";
import { importExcelFeedback } from "@/data/imports/import-excel-feedback";
import { seedAiEvaluationReviews } from "@/data/seeds/ai-evaluation-review-seed";

export function DataImportInitializer() {
  useEffect(() => {
    importExcelFeedback();
    seedAiEvaluationReviews();
  }, []);

  return null;
}
