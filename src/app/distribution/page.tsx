import type { Metadata } from "next";
import { DistributionWorkspace } from "@/components/distribution/distribution-workspace";

export const metadata: Metadata = { title: "问题分布" };

export default function DistributionPage() {
  return <DistributionWorkspace />;
}
