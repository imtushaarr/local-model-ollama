"use client";

import { useState, type FormEvent } from "react";
import { Button, ErrorText, inputClass } from "@/components/ui";
import { api } from "@/lib/api";

export function LoginForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api("/auth/sign-in", {
        method: "POST",
        body: { email: fields.get("email"), password: fields.get("password") },
      });
      // A full load on purpose: it drops everything the last session had in memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/dashboard");
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  }

  return (
    // "post" keeps the password out of the address if sent before the page is ready.
    <form method="post" onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium">
        Email
        <input className={`${inputClass} mt-1`} type="email" name="email" autoComplete="username" required />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input className={`${inputClass} mt-1`} type="password" name="password" autoComplete="current-password" required />
      </label>
      <Button type="submit" variant="primary" className="w-full justify-center" disabled={busy}>
        {busy ? "Logging in…" : "Log in"}
      </Button>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
