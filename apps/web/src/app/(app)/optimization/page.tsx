import { Lightbulb } from "lucide-react";
import type { Metadata } from "next";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Optimization" };

export default function OptimizationPage() {
  return (
    <>
      <PageHeader
        title="Optimization"
        description="Get actionable recommendations to switch models and save on costs."
      />
      <Card>
        <EmptyState
          icon={Lightbulb}
          title="No usage to analyze yet"
          description="Recommendations will appear here after an integration sends usage data."
        />
      </Card>
    </>
  );
}
