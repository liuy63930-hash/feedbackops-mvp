import type { Category } from "@/types/feedbackops";

export interface CategoryDefinition {
  name: Category;
  color: string;
}

export interface CategoryDatum extends CategoryDefinition {
  value: number;
  percentage: number;
}

export const categoryDefinitions: CategoryDefinition[] = [
  { name: "工作流/节点配置", color: "#4f86ed" },
  { name: "API/外部调用", color: "#7c6ee6" },
  { name: "知识库/RAG", color: "#55bec4" },
  { name: "代码/参数", color: "#f5b544" },
  { name: "插件/工具", color: "#e98b55" },
  { name: "发布部署/访问", color: "#79ad38" },
  { name: "计费/积分", color: "#f2762c" },
  { name: "模板/新手引导", color: "#df6ca7" },
  { name: "平台稳定性/服务体验", color: "#8b9bab" },
];

export const categoryColorMap = Object.fromEntries(
  categoryDefinitions.map((item) => [item.name, item.color]),
) as Partial<Record<Category, string>>;
