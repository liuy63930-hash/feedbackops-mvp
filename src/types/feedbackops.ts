export type EntityId = string;
export type ISODateTime = string;

export type Category =
  | "工作流/节点配置"
  | "API/外部调用"
  | "知识库/RAG"
  | "代码/参数"
  | "插件/工具"
  | "发布部署/访问"
  | "计费/积分"
  | "模板/新手引导"
  | "平台稳定性/服务体验"
  | "待确认分类";

export type CauseDirection =
  | "用户侧"
  | "产品侧"
  | "平台侧"
  | "模型侧"
  | "数据侧"
  | "运营侧"
  | "待确认";

export type Priority = "高" | "中" | "低" | "待确认";
export type NeedsRd = boolean | "待确认";

export interface AnalysisResult {
  summary: string;
  category: Category;
  causeDirection: CauseDirection;
  priority: Priority;
  confidence: number;
  categoryConfidence: number;
  causeDirectionConfidence: number;
  needsRd: NeedsRd;
  suggestion: string;
  reasoning: string;
}

export interface Feedback {
  id: EntityId;
  content: string;
  source: string;
  occurredAt: ISODateTime;
  createdAt: ISODateTime;
}

export interface Analysis extends AnalysisResult {
  id: EntityId;
  feedbackId: EntityId;
  feedback: string;
  promptVersion: string;
  createdAt: ISODateTime;
}

export type ReviewJudgment = "correct" | "partially_correct" | "incorrect";

export interface Review {
  id: EntityId;
  feedbackId: EntityId;
  analysisId: EntityId;
  judgment: ReviewJudgment;
  correctedCategory: Category;
  correctedPriority: Priority;
  additionalTags: Category[];
  note: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface ReviewResult {
  id: EntityId;
  reviewId: EntityId;
  feedbackId: EntityId;
  analysisId: EntityId;
  originalFeedback: string;
  aiCategory: Category;
  aiCauseDirection: CauseDirection;
  aiPriority: Priority;
  aiConfidence: number;
  humanCategory: Category;
  humanPriority: Priority;
  judgment: ReviewJudgment;
  humanNote: string;
  reviewedAt: ISODateTime;
}

export interface BadCaseCorrection {
  category: Category;
  priority: Priority;
  needsRd: NeedsRd;
  additionalTags: Category[];
}

export type BadCaseReason =
  | "review_incorrect"
  | "partially_correct"
  | "high_priority_unconfirmed";

export interface BadCase {
  id: EntityId;
  feedbackId: EntityId;
  analysisId: EntityId;
  reviewId: EntityId | null;
  // 快照字段，保证原始反馈和对应 Prompt 版本不受后续数据变化影响。
  originalFeedback: string;
  originalResult: AnalysisResult;
  correctedResult: BadCaseCorrection | null;
  deviationReason: string;
  promptVersion: string;
  generationReason: BadCaseReason;
  includedInPromptIteration: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface StorageCollection<T> {
  schemaVersion: number;
  seedVersion: string;
  updatedAt: ISODateTime;
  records: T[];
}
