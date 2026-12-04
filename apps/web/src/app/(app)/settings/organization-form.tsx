"use client";

import { useState, type FormEvent } from "react";
import { Button, ErrorText, inputClass } from "@/components/ui";
import { api } from "@/lib/api";

export function OrganizationForm({ name: saved }: { name: string }) {
  const [name, setName] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setDone(false);
    setError(null);
    try {
      const result = await api<{ name: string }>("/settings/organization", { method: "PATCH", body: { name } });
      setName(result.name);
      setDone(true);
    } catch (cause) {
      setError((cause as Error).message);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save} className="max-w-sm space-y-3">
      <label className="block text-sm font-medium">
        Name
        <input
          className={`${inputClass} mt-1`}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setDone(false);
          }}
          maxLength={120}
          required
        />
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
          Save name
        </Button>
        <span role="status" className="text-sm text-muted">{done && "Saved"}</span>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
