"use client";

import { Lock, User } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, ErrorText } from "@/components/ui";
import { api } from "@/lib/api";
import { PasswordForm } from "./password-form";
import { Section } from "./section";

export function AccountSettings() {
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState<"closed" | "open" | "changed">("closed");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ email: string }>("/settings").then(
      (settings) => setEmail(settings.email),
      (cause: Error) => setError(cause.message),
    );
  }, []);

  return (
    <Section
      icon={User}
      title="Account"
      description={email ?? (error ? "" : "Loading…")}
      action={
        password !== "open" && (
          <Button disabled={!email} onClick={() => setPassword("open")}>
            <Lock className="size-4" aria-hidden /> Change password
          </Button>
        )
      }
    >
      <ErrorText>{error}</ErrorText>
      <p role="status" className="text-sm text-muted">
        {password === "changed" && <span className="mt-3 block">Password changed. Other browsers have been logged out.</span>}
      </p>
      {email && password === "open" && (
        <div className="mt-5 border-t border-border pt-5">
          <PasswordForm email={email} onChanged={() => setPassword("changed")} onCancel={() => setPassword("closed")} />
        </div>
      )}
    </Section>
  );
}
