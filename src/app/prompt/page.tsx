import type { Metadata } from "next";
import { PromptWorkspace } from "@/components/prompt-workspace";

export const metadata: Metadata = { title: "Prompt 迭代" };

export default function PromptPage() {
  return <PromptWorkspace />;
}
