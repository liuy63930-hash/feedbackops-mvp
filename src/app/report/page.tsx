import type { Metadata } from "next";
import { ReportWorkspace } from "@/components/report/report-workspace";

export const metadata: Metadata = { title: "复盘报告" };

export default function ReportPage() {
  return <ReportWorkspace />;
}
