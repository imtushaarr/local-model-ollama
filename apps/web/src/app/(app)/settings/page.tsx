import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { AccountSettings } from "./account-settings";
import { Appearance } from "./appearance";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Manage your account and preferences." />
      <AccountSettings />
      <Appearance />
    </>
  );
}
