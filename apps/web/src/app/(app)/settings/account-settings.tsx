"use client";

import { useEffect, useState } from "react";
import { Card, ErrorText } from "@/components/ui";
import { api } from "@/lib/api";
import { OrganizationForm } from "./organization-form";
import { PasswordForm } from "./password-form";

interface Settings {
  email: string;
  organization: { name: string };
}

export function AccountSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Settings>("/settings").then(setSettings, (cause: Error) => setError(cause.message));
  }, []);

  if (!settings) {
    return error ? <ErrorText>{error}</ErrorText> : <p className="text-sm text-muted">Loading settings…</p>;
  }

  return (
    <>
      <Card title="Account" description="How you log in">
        <dl className="text-sm">
          <dt className="font-medium">Email</dt>
          <dd className="text-muted break-all">{settings.email}</dd>
        </dl>
      </Card>
      <Card title="Organization" description="Your providers, keys, customers and usage belong to it">
        <OrganizationForm name={settings.organization.name} />
      </Card>
      <Card title="Password" description="Changing it logs you out everywhere else">
        <PasswordForm email={settings.email} />
      </Card>
    </>
  );
}
