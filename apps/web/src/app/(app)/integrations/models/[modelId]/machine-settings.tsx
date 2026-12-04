"use client";

import { useState } from "react";
import { Button, Card, ErrorText, inputClass } from "@/components/ui";
import { api, type ModelDetail } from "@/lib/api";

const fields = [
  { key: "num_ctx", label: "Context window (num_ctx)", type: "number", step: 1 },
  { key: "keep_alive", label: "Keep loaded (keep_alive)", type: "text" },
  { key: "repeat_penalty", label: "Repeat penalty", type: "number", step: "any" },
] as const;

/** How Ollama runs the model. Response settings belong to each API key. */
export function MachineSettings({ model, onSaved }: { model: ModelDetail; onSaved: () => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(form: FormData) {
    setPending(true);
    setSaved(false);
    setError(null);
    const providerOptions = Object.fromEntries(
      fields
        .map(({ key, type }) => ({ key, type, value: String(form.get(key)).trim() }))
        .filter(({ value }) => value !== "")
        .map(({ key, type, value }) => [key, type === "number" ? Number(value) : value]),
    );
    try {
      await api(`/models/${model.id}`, { method: "PATCH", body: { providerOptions } });
      await onSaved();
      setSaved(true);
    } catch (cause) {
      setError((cause as Error).message);
    }
    setPending(false);
  }

  return (
    <Card title="Ollama settings" description="How your machine runs this model, for every API key. Empty means Ollama's default.">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save(new FormData(event.currentTarget));
        }}
        onChange={() => setSaved(false)}
        className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
      >
        {fields.map((field) => (
          <label key={field.key} className="space-y-1 text-sm">
            <span>{field.label}</span>
            <input
              name={field.key}
              type={field.type}
              step={"step" in field ? field.step : undefined}
              defaultValue={model.providerOptions[field.key] ?? ""}
              className={inputClass}
            />
          </label>
        ))}
        <Button type="submit" variant="primary" disabled={pending} className="justify-center">
          {pending ? "Saving…" : "Save"}
        </Button>
      </form>
      {saved && (
        <p role="status" className="mt-3 text-sm text-muted">
          Saved.
        </p>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
