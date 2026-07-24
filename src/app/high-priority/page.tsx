import type { Metadata } from "next";
import { HighPriorityWorkspace } from "@/components/high-priority-workspace";

export const metadata: Metadata = { title: "高优先级问题" };

export default function HighPriorityPage() {
  return <HighPriorityWorkspace />;
}
