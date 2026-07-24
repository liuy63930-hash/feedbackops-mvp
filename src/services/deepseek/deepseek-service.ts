import {
  ANALYSIS_ACTION_ITEMS,
  ANALYSIS_CAUSE_DIRECTIONS,
  ANALYSIS_PRIORITIES,
  ANALYSIS_SYSTEM_PROMPT,
  PROMPT_CATEGORY_TO_ANALYSIS_CATEGORY,
  buildAnalysisUserPrompt,
} from "@/prompts/analysis-prompt";
import type {
  AnalysisResult,
  Category,
  CauseDirection,
  Priority,
} from "@/types/feedbackops";
import {
  DASHBOARD_REPORT_SYSTEM_PROMPT,
  buildDashboardReportUserPrompt,
  type DashboardReportStats,
} from "@/prompts/dashboard-report-prompt";

const DEEPSEEK_API_URL = "https://api.deepseek.com/chat/completions";
const DEEPSEEK_MODEL = "deepseek-v4-flash";
const REQUEST_TIMEOUT_MS = 30_000;

interface DeepSeekResponse {
  choices?: Array<{
    finish_reason?: string;
    message?: {
      content?: string | null;
    };
  }>;
}

export class DeepSeekServiceError extends Error {
  constructor(
    message: string,
    public readonly kind: "configuration" | "upstream" | "invalid_response",
  ) {
    super(message);
    this.name = "DeepSeekServiceError";
  }
}

export interface DashboardReportInsight {
  summary: string;
  causeAnalysis: string;
  suggestions: string;
}

function isString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isAllowedValue<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

function normalizePromptCategory(value: string) {
  return value.replace(/\s+/g, "");
}

const ANALYSIS_CATEGORIES = Array.from(
  new Set(Object.values(PROMPT_CATEGORY_TO_ANALYSIS_CATEGORY)),
);

const DEFAULT_ANALYSIS_CATEGORY: Category = "待确认分类";
const DEFAULT_ANALYSIS_CAUSE: CauseDirection = "待确认";
const DEFAULT_ANALYSIS_PRIORITY: Priority = "待确认";
const DEFAULT_ANALYSIS_CONFIDENCE = 0.5;

function parseRootCauses(value: string): CauseDirection[] {
  const directions = value
    .split(/[、,，/＋+和及\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  if (
    directions.length < 1 ||
    directions.length > 2 ||
    !directions.every((direction) =>
      isAllowedValue(ANALYSIS_CAUSE_DIRECTIONS, direction),
    )
  ) {
    return [];
  }

  return directions as CauseDirection[];
}

function extractJsonObject(content: string): string | null {
  const start = content.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < content.length; index += 1) {
    const character = content[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }

    if (character === '"') {
      inString = true;
    } else if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
      if (depth === 0) return content.slice(start, index + 1);
    }
  }

  return null;
}

function parseJsonPayload(content: string): {
  value: unknown;
  recovered: boolean;
} {
  const trimmed = content.trim();

  try {
    return { value: JSON.parse(trimmed), recovered: false };
  } catch {
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidates = [fencedMatch?.[1], trimmed].filter(
      (candidate): candidate is string => Boolean(candidate),
    );

    for (const candidate of candidates) {
      const jsonObject = extractJsonObject(candidate);
      if (!jsonObject) continue;

      const repairedCandidates = [
        jsonObject,
        jsonObject
          .replace(/[“”]/g, '"')
          .replace(/[‘’]/g, "'")
          .replace(/,\s*([}\]])/g, "$1")
          .replace(/([{,]\s*)([A-Za-z_][\w&]*)(\s*:)/g, '$1"$2"$3'),
      ];

      for (const repairedCandidate of repairedCandidates) {
        try {
          return { value: JSON.parse(repairedCandidate), recovered: true };
        } catch {
          // Continue trying the remaining repair candidates.
        }
      }
    }
  }

  throw new Error("No valid JSON object found in response.");
}

function readString(
  result: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = result[key];
    if (isString(value)) return value.trim();
  }
  return undefined;
}

function normalizeBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "是" || value === "true") {
    return true;
  }
  if (value === 0 || value === "0" || value === "否" || value === "false") {
    return false;
  }
  return undefined;
}

function normalizeConfidence(value: unknown) {
  const stringValue = typeof value === "string" ? value.trim() : "";
  const isPercentage = stringValue.endsWith("%");
  const numericValue =
    typeof value === "number"
      ? value
      : stringValue
        ? Number(isPercentage ? stringValue.slice(0, -1) : stringValue)
        : Number.NaN;
  if (!Number.isFinite(numericValue)) return DEFAULT_ANALYSIS_CONFIDENCE;
  const normalizedValue =
    isPercentage || numericValue > 1 ? numericValue / 100 : numericValue;
  return Math.min(1, Math.max(0, normalizedValue));
}

function normalizeCategory(value: unknown): Category | undefined {
  if (!isString(value)) return undefined;
  return PROMPT_CATEGORY_TO_ANALYSIS_CATEGORY[normalizePromptCategory(value)];
}

function normalizePriority(value: unknown): Priority | undefined {
  return isAllowedValue(ANALYSIS_PRIORITIES, value) ? value : undefined;
}

function normalizeActionItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is string => isAllowedValue(ANALYSIS_ACTION_ITEMS, item),
  );
}

function buildFallbackSummary(feedbackContent: string) {
  const summary = feedbackContent.replace(/\s+/g, " ").trim().slice(0, 50);
  return summary || "用户反馈内容待进一步确认";
}

function buildFallbackAnalysisResult(feedbackContent: string): AnalysisResult {
  return {
    summary: buildFallbackSummary(feedbackContent),
    category: DEFAULT_ANALYSIS_CATEGORY,
    causeDirection: DEFAULT_ANALYSIS_CAUSE,
    priority: DEFAULT_ANALYSIS_PRIORITY,
    confidence: DEFAULT_ANALYSIS_CONFIDENCE,
    categoryConfidence: DEFAULT_ANALYSIS_CONFIDENCE,
    causeDirectionConfidence: DEFAULT_ANALYSIS_CONFIDENCE,
    needsRd: "待确认",
    suggestion: "建议结合原始反馈进一步核查问题原因并跟进处理。",
    reasoning: "模型返回格式异常，已使用稳定性默认值保存，建议进入人工复核。",
  };
}

function normalizeAnalysisResult(
  value: unknown,
  feedbackContent: string,
): AnalysisResult | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const result = value as Record<string, unknown>;
  const summary =
    readString(result, "summary", "clean_feedback") ??
    buildFallbackSummary(feedbackContent);
  const category = normalizeCategory(result.category) ?? DEFAULT_ANALYSIS_CATEGORY;
  const priority = normalizePriority(result.priority) ?? DEFAULT_ANALYSIS_PRIORITY;

  const rawCause = readString(
    result,
    "cause_direction",
    "causeDirection",
    "root_cause",
  );
  const causeDirection = rawCause
    ? (parseRootCauses(rawCause)[0] ?? DEFAULT_ANALYSIS_CAUSE)
    : DEFAULT_ANALYSIS_CAUSE;
  const needsRd =
    normalizeBoolean(
      result["needsR&D"] ??
        result.needs_rd ??
        result.needsRd ??
        result["needs_r&d"],
    ) ?? "待确认";
  const confidence = normalizeConfidence(result.confidence);
  const categoryConfidence = normalizeConfidence(
    result.categoryConfidence ?? result.category_confidence,
  );
  const causeDirectionConfidence = normalizeConfidence(
    result.causeDirectionConfidence ?? result.cause_direction_confidence,
  );
  const actionItems = normalizeActionItems(result.action_items);
  const followUp = normalizeBoolean(result.follow_up);
  const directSuggestion = readString(result, "suggestion");
  const suggestion =
    directSuggestion ??
    (actionItems.length > 0
      ? `${followUp === true ? "需要运营跟进" : "暂不需要运营跟进"}；建议动作：${actionItems.join("、")}。`
      : "建议结合原始反馈进一步核查问题原因并跟进处理。");
  const directReasoning = readString(result, "reasoning");
  const rootCauseReason = readString(result, "root_cause_reason");
  const priorityReason = readString(result, "priority_reason");
  const subTag = readString(result, "sub_tag");
  const moduleName = readString(result, "module");
  const reasoningParts = [
    `问题分类为“${category}”${subTag ? `（子标签：${subTag}${moduleName ? `，涉及模块：${moduleName}` : ""}）` : moduleName ? `（涉及模块：${moduleName}）` : ""}`,
    rootCauseReason
      ? `归因为“${causeDirection}”：${rootCauseReason}`
      : `归因方向为“${causeDirection}”`,
    priorityReason
      ? `优先级为“${priority}”：${priorityReason}`
      : `按问题影响程度判断优先级为“${priority}”`,
  ];

  return {
    summary,
    category,
    causeDirection,
    priority,
    confidence,
    categoryConfidence,
    causeDirectionConfidence,
    needsRd,
    suggestion,
    reasoning: directReasoning ?? reasoningParts.join("；"),
  };
}

function isAnalysisResult(value: unknown): value is AnalysisResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  const result = value as Record<string, unknown>;
  const expectedKeys = [
    "summary",
    "category",
    "causeDirection",
    "priority",
    "confidence",
    "categoryConfidence",
    "causeDirectionConfidence",
    "needsRd",
    "suggestion",
    "reasoning",
  ];

  return (
    Object.keys(result).length === expectedKeys.length &&
    expectedKeys.every((key) => key in result) &&
    isString(result.summary) &&
    isAllowedValue(ANALYSIS_CATEGORIES, result.category) &&
    isAllowedValue(ANALYSIS_CAUSE_DIRECTIONS, result.causeDirection) &&
    isAllowedValue(ANALYSIS_PRIORITIES, result.priority) &&
    typeof result.confidence === "number" &&
    result.confidence >= 0 &&
    result.confidence <= 1 &&
    typeof result.categoryConfidence === "number" &&
    result.categoryConfidence >= 0 &&
    result.categoryConfidence <= 1 &&
    typeof result.causeDirectionConfidence === "number" &&
    result.causeDirectionConfidence >= 0 &&
    result.causeDirectionConfidence <= 1 &&
    (typeof result.needsRd === "boolean" || result.needsRd === "待确认") &&
    isString(result.suggestion) &&
    isString(result.reasoning)
  );
}

function logInvalidResponse(
  message: string,
  rawContent: string,
  error?: unknown,
) {
  console.error("[DeepSeek analysis] 返回格式异常", {
    message,
    rawContent,
    error: error instanceof Error ? error.message : undefined,
  });
}

function parseAnalysisResult(
  content: string,
  feedbackContent: string,
): AnalysisResult {
  let payload: { value: unknown; recovered: boolean };

  try {
    payload = parseJsonPayload(content);
  } catch (error) {
    logInvalidResponse("无法提取有效 JSON", content, error);
    return buildFallbackAnalysisResult(feedbackContent);
  }

  if (payload.recovered) {
    console.warn("[DeepSeek analysis] 已从非标准返回中提取 JSON", {
      rawContent: content,
    });
  }

  const normalized = normalizeAnalysisResult(payload.value, feedbackContent);
  if (!normalized || !isAnalysisResult(normalized)) {
    logInvalidResponse("标准化后仍不符合 Analysis 数据结构", content);
    return buildFallbackAnalysisResult(feedbackContent);
  }

  return normalized;
}

export async function analyzeFeedbackWithDeepSeek(
  feedbackContent: string,
): Promise<AnalysisResult> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new DeepSeekServiceError(
      "未配置 DEEPSEEK_API_KEY。",
      "configuration",
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages: [
          { role: "system", content: ANALYSIS_SYSTEM_PROMPT },
          {
            role: "user",
            content: buildAnalysisUserPrompt(feedbackContent),
          },
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 1200,
        stream: false,
      }),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new DeepSeekServiceError(
        `DeepSeek 请求失败（HTTP ${response.status}）。`,
        "upstream",
      );
    }

    const payload = (await response.json()) as DeepSeekResponse;
    const choice = payload.choices?.[0];
    const content = choice?.message?.content;

    if (!content) {
      logInvalidResponse("DeepSeek 返回内容为空", "");
      return buildFallbackAnalysisResult(feedbackContent);
    }

    if (choice?.finish_reason === "length") {
      logInvalidResponse("DeepSeek 返回内容被截断，尝试修复或使用默认结果", content);
    }

    return parseAnalysisResult(content, feedbackContent);
  } catch (error) {
    if (error instanceof DeepSeekServiceError) throw error;

    if (error instanceof Error && error.name === "AbortError") {
      throw new DeepSeekServiceError("DeepSeek 请求超时。", "upstream");
    }

    throw new DeepSeekServiceError("无法连接 DeepSeek 服务。", "upstream");
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateDashboardReportInsight(
  stats: DashboardReportStats,
): Promise<DashboardReportInsight> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new DeepSeekServiceError(
      "未配置 DEEPSEEK_API_KEY。",
      "configuration",
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages: [
          { role: "system", content: DASHBOARD_REPORT_SYSTEM_PROMPT },
          { role: "user", content: buildDashboardReportUserPrompt(stats) },
        ],
        response_format: { type: "json_object" },
        temperature: 0.2,
        max_tokens: 900,
        stream: false,
      }),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new DeepSeekServiceError(
        `DeepSeek 请求失败（HTTP ${response.status}）。`,
        "upstream",
      );
    }

    const payload = (await response.json()) as DeepSeekResponse;
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      throw new DeepSeekServiceError(
        "DeepSeek 返回内容为空或不完整。",
        "invalid_response",
      );
    }

    let parsed: unknown;
    try {
      parsed = parseJsonPayload(content).value;
    } catch (error) {
      logInvalidResponse("复盘报告无法提取有效 JSON", content, error);
      throw new DeepSeekServiceError(
        "DeepSeek 返回了无法解析的复盘内容。",
        "invalid_response",
      );
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      logInvalidResponse("复盘报告返回结构异常", content);
      throw new DeepSeekServiceError(
        "DeepSeek 返回的复盘内容结构异常。",
        "invalid_response",
      );
    }

    const result = parsed as Record<string, unknown>;
    const summary = readString(result, "summary");
    const causeAnalysis = readString(result, "causeAnalysis", "cause_analysis");
    const suggestions = readString(result, "suggestions", "suggestion");
    if (!summary || !causeAnalysis || !suggestions) {
      logInvalidResponse("复盘报告缺少必要字段", content);
      throw new DeepSeekServiceError(
        "DeepSeek 返回的复盘内容缺少必要字段。",
        "invalid_response",
      );
    }

    return { summary, causeAnalysis, suggestions };
  } catch (error) {
    if (error instanceof DeepSeekServiceError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new DeepSeekServiceError("DeepSeek 请求超时。", "upstream");
    }
    throw new DeepSeekServiceError("无法连接 DeepSeek 服务。", "upstream");
  } finally {
    clearTimeout(timeout);
  }
}
