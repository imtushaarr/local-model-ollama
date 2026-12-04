"use client";

import { useState, type FormEvent } from "react";
import { Button, ErrorText, inputClass } from "@/components/ui";
import { api } from "@/lib/api";

const fields = [
  { name: "currentPassword", label: "Current password", autoComplete: "current-password", minLength: 1 },
  { name: "newPassword", label: "New password (at least 8 characters)", autoComplete: "new-password", minLength: 8 },
  { name: "repeated", label: "Repeat the new password", autoComplete: "new-password", minLength: 8 },
];

export function PasswordForm({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { currentPassword, newPassword, repeated } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    setDone(false);
    setError(null);
    if (newPassword !== repeated) {
      setError("The new passwords differ");
      return;
    }
    setBusy(true);
    try {
      await api("/auth/password", { method: "POST", body: { currentPassword, newPassword } });
      form.reset();
      setDone(true);
    } catch (cause) {
      setError((cause as Error).message);
    }
    setBusy(false);
  }

  return (
    // "post" keeps passwords out of the address if sent before the page is ready.
    <form method="post" onSubmit={save} className="max-w-sm space-y-3">
      {/* Tells password managers which account is changing. */}
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      {fields.map(({ label, ...field }) => (
        <label key={field.name} className="block text-sm font-medium">
          {label}
          <input className={`${inputClass} mt-1`} type="password" maxLength={256} required {...field} />
        </label>
      ))}
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Changing…" : "Change password"}
        </Button>
        <span role="status" className="text-sm text-muted">{done && "Password changed"}</span>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
