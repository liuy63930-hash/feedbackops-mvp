import {
  listAnalyses,
  listBadCases,
} from "@/data/repositories/feedbackops-repository";
import type { BadCase, Category } from "@/types/feedbackops";

export type PromptEvaluationStatus = "基准版本" | "待评测" | "已完成首轮评测";

export interface PromptIterationView {
  id: string;
  version: string;
  updatedAt: string;
  description: string;
  changes: string;
  evaluationStatus: PromptEvaluationStatus;
  evidence?: {
    originalFeedback: string;
    originalJudgment: string;
    correctedJudgment: string;
    deviationReason: string;
    optimizationDirection: string;
    optimizedPrompt: string;
  };
}

const promptDirections: Record<Category, string> = {
  "工作流/节点配置": "补充节点连接、变量传递、输入输出为空和条件判断异常的区分规则",
  "API/外部调用": "补充鉴权、额度、请求参数、超时和返回为空等外部调用异常规则",
  "知识库/RAG": "明确文档解析、索引、召回和检索结果异常的分类边界",
  "代码/参数": "加强代码运行、沙箱、参数名称、变量类型和上下游格式的识别",
  "插件/工具": "区分插件授权、配置缺失、工具不可用和运行结果异常",
  "发布部署/访问": "加强部署失败、发布后无法访问、权限和环境配置异常的识别",
  "计费/积分": "区分规则咨询、额度不足、异常扣费和积分损失",
  "模板/新手引导": "识别功能入口不可发现、操作路径不清晰和模板使用问题",
  "平台稳定性/服务体验": "识别卡顿、崩溃、服务不可用和持续性体验问题",
  待确认分类: "补充无法稳定归类反馈的识别边界，并要求对不确定结果明确标记待确认",
};

function compact(value: string, maxLength: number) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength)}…`
    : normalized;
}

function formatNeedsRd(value: BadCase["originalResult"]["needsRd"]) {
  return value === "待确认" ? "待确认" : value ? "是" : "否";
}

function buildOptimizedPrompt(badCase: BadCase, category: Category) {
  const correction = badCase.correctedResult;
  const correctedRule = correction
    ? `人工修正目标为分类「${correction.category}」、补充标签「${correction.additionalTags.length > 0 ? correction.additionalTags.join("、") : "无"}」、优先级「${correction.priority}」、needsRd=${correction.needsRd === "待确认" ? "待确认" : correction.needsRd ? "true" : "false"}。`
    : "该记录尚未完成人工修正，输出时需要明确标记待确认项。";

  return `当用户反馈涉及「${category}」时，先${promptDirections[category]}。${correctedRule}必须分别输出 summary、category、causeDirection、priority、needsRd、suggestion 和 reasoning，并在 reasoning 中说明优先级与产研判断依据。`;
}

export function getPromptIterationViews(): PromptIterationView[] {
  const analysisById = new Map(
    listAnalyses().map((analysis) => [analysis.id, analysis]),
  );

  return listBadCases()
    .filter((badCase) => badCase.includedInPromptIteration)
    .map((badCase): PromptIterationView => {
      const analysis = analysisById.get(badCase.analysisId);
      const originalResult = analysis ?? badCase.originalResult;
      const currentCategory =
        badCase.correctedResult?.category ?? originalResult.category;
      const optimizationDirection = `${promptDirections[currentCategory]}；针对“${compact(
        badCase.deviationReason,
        72,
      )}”补充反例和边界条件，并参考原分析建议“${compact(
        originalResult.suggestion,
        64,
      )}”完善处理规则`;
      const originalJudgment = `摘要：${originalResult.summary}；分类：${originalResult.category}；优先级：${originalResult.priority}；需要产研：${formatNeedsRd(originalResult.needsRd)}`;
      const correctedJudgment = badCase.correctedResult
        ? `分类：${badCase.correctedResult.category}；补充标签：${badCase.correctedResult.additionalTags.length > 0 ? badCase.correctedResult.additionalTags.join("、") : "无"}；优先级：${badCase.correctedResult.priority}；需要产研：${formatNeedsRd(badCase.correctedResult.needsRd)}`
        : "尚未完成人工修正";
      const optimizedPrompt = buildOptimizedPrompt(badCase, currentCategory);

      return {
        id: `prompt-iteration-${badCase.id}`,
        version: badCase.promptVersion || "未记录版本",
        updatedAt: badCase.updatedAt,
        description: `当前问题类型：${currentCategory}。原始用户反馈：${badCase.originalFeedback}。AI原分析结果：${originalResult.summary}；分类=${originalResult.category}，优先级=${originalResult.priority}，needsRd=${formatNeedsRd(originalResult.needsRd)}，判断依据=${compact(originalResult.reasoning, 80)}。错误原因：${badCase.deviationReason}`,
        changes: `Prompt优化方向：${optimizationDirection}。优化后Prompt示例：${optimizedPrompt}`,
        evaluationStatus: "待评测",
        evidence: {
          originalFeedback: badCase.originalFeedback,
          originalJudgment,
          correctedJudgment,
          deviationReason: badCase.deviationReason,
          optimizationDirection,
          optimizedPrompt,
        },
      };
    })
    .sort(
      (left, right) =>
        new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
    );
}
