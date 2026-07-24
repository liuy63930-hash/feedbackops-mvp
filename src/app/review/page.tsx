import type { Metadata } from "next";
import { ReviewWorkspace } from "@/components/review-workspace";

export const metadata: Metadata = { title: "人工复核" };

export default function ReviewPage() {
  return <ReviewWorkspace />;
}
