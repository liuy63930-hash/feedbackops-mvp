export const STORAGE_SCHEMA_VERSION = 1;
export const SEED_VERSION = "2026-07-20.1";

export const STORAGE_KEYS = {
  feedbacks: "feedbackops-copilot:v1:feedbacks",
  analyses: "feedbackops-copilot:v1:analyses",
  reviews: "feedbackops-copilot:v1:reviews",
  reviewResults: "feedbackops-copilot:v1:review-results",
  badCases: "feedbackops-copilot:v1:bad-cases",
} as const;
