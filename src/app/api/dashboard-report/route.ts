import { NextResponse } from "next/server";
import {
  DeepSeekServiceError,
  generateDashboardReportInsight,
} from "@/services/deepseek/deepseek-service";
import type { DashboardReportStats } from "@/prompts/dashboard-report-prompt";

export const runtime = "nodejs";

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isDashboardReportStats(value: unknown): value is DashboardReportStats {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const stats = value as Record<string, unknown>;
  if (
    !isNonNegativeNumber(stats.feedbackTotal) ||
    !isNonNegativeNumber(stats.analyzedTotal) ||
    !isNonNegativeNumber(stats.highPriorityCount) ||
    !Array.isArray(stats.top3) ||
    stats.top3.length > 3
  ) {
    return false;
  }

  return stats.top3.every((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const topItem = item as Record<string, unknown>;
    return (
      typeof topItem.category === "string" &&
      isNonNegativeNumber(topItem.count) &&
      isNonNegativeNumber(topItem.percentage)
    );
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求内容不是有效的 JSON。" }, { status: 400 });
  }

  const stats =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>).stats
      : null;
  if (!isDashboardReportStats(stats)) {
    return NextResponse.json({ error: "复盘统计数据格式不正确。" }, { status: 400 });
  }

  try {
    const insight = await generateDashboardReportInsight(stats);
    return NextResponse.json({ insight });
  } catch (error) {
    if (error instanceof DeepSeekServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.kind === "configuration" ? 500 : 502 },
      );
    }
    return NextResponse.json({ error: "复盘分析生成失败。" }, { status: 500 });
  }
}
