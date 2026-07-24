import type { Metadata } from "next";
import { AnalysisWorkspace } from "@/components/analysis-workspace";

export const metadata: Metadata = { title: "反馈分析" };

export default function AnalysisPage() {
  return <AnalysisWorkspace />;
}
