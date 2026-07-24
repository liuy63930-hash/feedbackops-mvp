import { NextResponse } from "next/server";
import {
  analyzeFeedbackWithDeepSeek,
  DeepSeekServiceError,
} from "@/services/deepseek/deepseek-service";
import { ANALYSIS_PROMPT_VERSION } from "@/prompts/analysis-prompt";
import type { Analysis } from "@/types/feedbackops";

export const runtime = "nodejs";

const MAX_FEEDBACK_LENGTH = 5000;

interface AnalysisRequestBody {
  feedbackId?: unknown;
  content?: unknown;
}

export async function POST(request: Request) {
  let body: AnalysisRequestBody;

  try {
    body = (await request.json()) as AnalysisRequestBody;
  } catch {
    return NextResponse.json({ error: "请求内容不是有效的 JSON。" }, { status: 400 });
  }

  const feedbackId = typeof body.feedbackId === "string" ? body.feedbackId.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";

  if (!feedbackId) {
    return NextResponse.json({ error: "缺少 feedbackId。" }, { status: 400 });
  }

  if (!content) {
    return NextResponse.json({ error: "请输入用户反馈内容。" }, { status: 400 });
  }

  if (content.length > MAX_FEEDBACK_LENGTH) {
    return NextResponse.json(
      { error: `用户反馈不能超过 ${MAX_FEEDBACK_LENGTH} 个字符。` },
      { status: 400 },
    );
  }

  try {
    const result = await analyzeFeedbackWithDeepSeek(content);
    const analysis: Analysis = {
      id: `analysis-${crypto.randomUUID()}`,
      feedbackId,
      feedback: content,
      ...result,
      promptVersion: ANALYSIS_PROMPT_VERSION,
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json({ analysis });
  } catch (error) {
    if (error instanceof DeepSeekServiceError) {
      const status = error.kind === "configuration" ? 500 : 502;
      return NextResponse.json({ error: error.message }, { status });
    }

    return NextResponse.json({ error: "分析服务暂时不可用。" }, { status: 500 });
  }
}
