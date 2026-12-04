import type { Metadata } from "next";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, PageHeader } from "@/components/ui";
import { AccountSettings } from "./account-settings";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Manage your account and preferences" />
      <AccountSettings />
      <Card title="Appearance" description="Follows your system by default">
        <ThemeToggle />
      </Card>
    </>
  );
}
