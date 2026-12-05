"use client";

import { useState, type FormEvent } from "react";
import { Button, ErrorText, inputClass } from "@/components/ui";
import { api } from "@/lib/api";

const fields = [
  { name: "currentPassword", label: "Current password", autoComplete: "current-password", minLength: 1 },
  { name: "newPassword", label: "New password (at least 8 characters)", autoComplete: "new-password", minLength: 8 },
  { name: "repeated", label: "Repeat the new password", autoComplete: "new-password", minLength: 8 },
];

export function PasswordForm({
  email,
  onChanged,
  onCancel,
}: {
  email: string;
  onChanged: () => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { currentPassword, newPassword, repeated } = Object.fromEntries(new FormData(event.currentTarget)) as Record<
      string,
      string
    >;
    setError(null);
    if (newPassword !== repeated) {
      setError("The new passwords differ");
      return;
    }
    setBusy(true);
    try {
      await api("/auth/password", { method: "POST", body: { currentPassword, newPassword } });
      onChanged();
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  }

  return (
    // "post" keeps passwords out of the address if sent before the page is ready.
    <form method="post" onSubmit={save} className="max-w-sm space-y-3">
      <p className="text-sm text-muted">Changing it logs you out everywhere else.</p>
      {/* Tells password managers which account is changing. */}
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      {fields.map(({ label, ...field }) => (
        <label key={field.name} className="block text-sm font-medium">
          {label}
          <input
            className={`${inputClass} mt-1`}
            type="password"
            maxLength={256}
            required
            autoFocus={field.name === "currentPassword"}
            {...field}
          />
        </label>
      ))}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Changing…" : "Change password"}
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
