import type { Metadata } from "next";
import { DashboardPanel } from "./dashboard-panel";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return <DashboardPanel />;
}
