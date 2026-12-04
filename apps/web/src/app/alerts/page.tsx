import { Bell, Plus } from "lucide-react";
import type { Metadata } from "next";
import { Card, EmptyState, PageHeader, SoonButton } from "@/components/ui";

export const metadata: Metadata = { title: "Alerts" };

export default function AlertsPage() {
  const create = (variant: "primary" | "secondary") => (
    <SoonButton variant={variant}>
      <Plus className="size-4" aria-hidden /> Create Alert
    </SoonButton>
  );

  return (
    <>
      <PageHeader
        title="Alerts"
        description="Set up budget alerts and anomaly detection"
        actions={create("primary")}
      />
      <Card>
        <EmptyState
          icon={Bell}
          title="No alerts configured"
          description="Create your first alert to get notified about spending thresholds."
          action={create("secondary")}
        />
      </Card>
    </>
  );
}
