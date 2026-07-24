import type { Category } from "@/types/feedbackops";

export interface DashboardReportTopItem {
  category: Category;
  count: number;
  percentage: number;
}

export interface DashboardReportStats {
  feedbackTotal: number;
  analyzedTotal: number;
  highPriorityCount: number;
  top3: DashboardReportTopItem[];
}

export const DASHBOARD_REPORT_SYSTEM_PROMPT = `你是 AI 产品运营分析助手。

你会收到一份已经由代码准确计算的反馈统计结果。你的任务仅是基于这些统计生成运营分析，不得修改、补充或虚构任何数量、占比和排名。

请严格输出 JSON：
{
  "summary": "本周问题总结",
  "causeAnalysis": "高频问题可能原因、涉及模块和对用户影响",
  "suggestions": "可执行的优化建议"
}

要求：
- summary 必须结合 Top3 和高优问题进行总结。
- causeAnalysis 对未被数据直接证明的原因使用“可能”“建议进一步核查”等审慎表述。
- suggestions 给出可执行动作，例如 FAQ、错误提示、产品流程或排查机制优化。
- 不得输出 JSON 以外的内容。`;

export function buildDashboardReportUserPrompt(stats: DashboardReportStats) {
  return `请基于以下代码统计结果生成分析：\n${JSON.stringify(stats, null, 2)}`;
}
