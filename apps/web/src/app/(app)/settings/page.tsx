import { KeyRound, Plus, User } from "lucide-react";
import type { Metadata } from "next";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, EmptyState, PageHeader, SoonButton } from "@/components/ui";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Manage your account and preferences" />
      <Card title="Profile" description="Your account information">
        <EmptyState
          icon={User}
          title="Not signed in"
          description="Profile details and sign out will arrive with authentication."
        />
      </Card>
      <Card
        title="API Keys"
        description="Manage API keys for programmatic access to Exorai"
        action={
          <SoonButton variant="primary">
            <Plus className="size-4" aria-hidden /> Generate New Key
          </SoonButton>
        }
      >
        <EmptyState
          icon={KeyRound}
          title="No API keys yet"
          description="Keys will be used to send usage data to Exorai."
        />
      </Card>
      <Card title="Appearance" description="Follows your system by default">
        <ThemeToggle />
      </Card>
    </>
  );
}
