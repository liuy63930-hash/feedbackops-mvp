import type { Metadata } from "next";
import { DashboardWorkspace } from "@/components/dashboard/dashboard-workspace";

export const metadata: Metadata = { title: "首页看板" };

export default function DashboardPage() {
  return <DashboardWorkspace />;
}
