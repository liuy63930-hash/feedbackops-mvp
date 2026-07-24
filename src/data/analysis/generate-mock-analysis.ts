import type {
  Analysis,
  Category,
  CauseDirection,
  Feedback,
  Priority,
} from "@/types/feedbackops";

const categoryRules: Array<{ category: Category; keywords: string[] }> = [
  {
    category: "发布部署/访问",
    keywords: ["部署", "发布", "上线", "访问", "打不开", "链接"],
  },
  {
    category: "计费/积分",
    keywords: ["计费", "积分", "额度", "扣费", "账单"],
  },
  {
    category: "API/外部调用",
    keywords: ["API", "接口", "请求", "500", "调用", "返回为空"],
  },
  {
    category: "知识库/RAG",
    keywords: ["知识库", "RAG", "召回", "检索", "文档"],
  },
  {
    category: "代码/参数",
    keywords: ["代码", "参数", "变量", "沙箱", "脚本"],
  },
  {
    category: "插件/工具",
    keywords: ["插件", "工具", "扩展"],
  },
  {
    category: "模板/新手引导",
    keywords: ["模板", "新手", "入口", "教程", "不会用"],
  },
  {
    category: "平台稳定性/服务体验",
    keywords: ["卡顿", "崩溃", "白屏", "服务", "稳定", "加载"],
  },
  {
    category: "工作流/节点配置",
    keywords: ["工作流", "节点", "条件", "输出", "连线", "配置"],
  },
];

const categorySettings: Record<
  Category,
  { causeDirection: CauseDirection; suggestion: string }
> = {
  "工作流/节点配置": {
    causeDirection: "产品侧",
    suggestion: "检查节点连接、输入输出映射和变量传递配置，并根据报错节点逐项定位。",
  },
  "API/外部调用": {
    causeDirection: "平台侧",
    suggestion: "核对接口地址、鉴权信息、请求参数和返回日志，确认调用失败的具体环节。",
  },
  "知识库/RAG": {
    causeDirection: "数据侧",
    suggestion: "检查知识库文档解析、索引状态和召回配置，确认内容是否已成功入库。",
  },
  "代码/参数": {
    causeDirection: "用户侧",
    suggestion: "检查代码节点运行日志、参数名称和变量类型，确认上下游数据格式一致。",
  },
  "插件/工具": {
    causeDirection: "平台侧",
    suggestion: "检查插件授权、配置项和运行日志，确认工具服务当前是否可用。",
  },
  "发布部署/访问": {
    causeDirection: "平台侧",
    suggestion: "请产研排查部署日志和访问权限，确认部署失败原因并检查发布环境状态。",
  },
  "计费/积分": {
    causeDirection: "产品侧",
    suggestion: "核对积分消耗记录、计费规则和任务执行日志，确认是否存在异常扣费。",
  },
  "模板/新手引导": {
    causeDirection: "运营侧",
    suggestion: "提供对应功能入口、操作步骤和示例教程，补充关键流程的新手引导。",
  },
  "平台稳定性/服务体验": {
    causeDirection: "平台侧",
    suggestion: "检查服务状态和错误日志，确认异常时间段、影响范围及恢复情况。",
  },
  待确认分类: {
    causeDirection: "待确认",
    suggestion: "建议结合原始反馈补充上下文，并通过人工复核确认问题分类和处理方向。",
  },
};

function createId(prefix: string) {
  const randomId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${randomId}`;
}

function detectCategory(content: string): Category {
  return (
    categoryRules.find((rule) =>
      rule.keywords.some((keyword) => content.toLowerCase().includes(keyword.toLowerCase())),
    )?.category ?? "平台稳定性/服务体验"
  );
}

function detectPriority(content: string): Priority {
  const highImpactKeywords = [
    "失败",
    "打不开",
    "无法访问",
    "无法使用",
    "报错",
    "500",
    "超时",
    "扣除",
    "崩溃",
  ];
  if (highImpactKeywords.some((keyword) => content.includes(keyword))) return "高";

  const mediumImpactKeywords = ["异常", "不生效", "不清楚", "找不到", "返回为空"];
  if (mediumImpactKeywords.some((keyword) => content.includes(keyword))) return "中";

  return "低";
}

function buildSummary(content: string, category: Category) {
  const normalized = content.trim().replace(/\s+/g, " ");
  const excerpt = normalized.length > 84 ? `${normalized.slice(0, 84)}…` : normalized;
  return `用户反馈${category}相关问题：${excerpt}`;
}

export function generateMockAnalysis(feedback: Feedback): Analysis {
  const category = detectCategory(feedback.content);
  const priority = detectPriority(feedback.content);
  const settings = categorySettings[category];
  const needsRd =
    priority === "高" ||
    !["模板/新手引导", "代码/参数"].includes(category);

  return {
    id: createId("analysis"),
    feedbackId: feedback.id,
    feedback: feedback.content,
    summary: buildSummary(feedback.content, category),
    category,
    causeDirection: settings.causeDirection,
    priority,
    confidence: 0.82,
    categoryConfidence: 0.82,
    causeDirectionConfidence: 0.82,
    needsRd,
    suggestion: settings.suggestion,
    reasoning: `反馈内容命中“${category}”问题特征，并根据是否出现失败、无法访问、报错或异常等影响描述判断为${priority}优先级；${
      needsRd ? "需要产研进一步定位处理。" : "当前可优先通过配置指导或运营支持处理。"
    }`,
    promptVersion: "v1.0.0",
    createdAt: new Date().toISOString(),
  };
}
