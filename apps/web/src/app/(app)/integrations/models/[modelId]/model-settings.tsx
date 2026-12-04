"use client";

import { useState } from "react";
import { Button, Card, ErrorText, inputClass } from "@/components/ui";
import { api, type ModelDetail, trimPrice } from "@/lib/api";

export function ModelSettings({
  model,
  onSaved,
}: {
  model: ModelDetail;
  onSaved: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(form: FormData) {
    setPending(true);
    setSaved(false);
    setError(null);
    try {
      await api(`/models/${model.id}`, {
        method: "PATCH",
        body: {
          displayName: String(form.get("displayName")).trim() || null,
          inputPricePerMillionUsd: String(form.get("inputPrice")).trim(),
          outputPricePerMillionUsd: String(form.get("outputPrice")).trim(),
        },
      });
      await onSaved();
      setSaved(true);
    } catch (cause) {
      setError((cause as Error).message);
    }
    setPending(false);
  }

  const price = (name: string, label: string, value: string) => (
    <label className="space-y-1 text-sm">
      <span>{label}</span>
      <input
        name={name}
        required
        inputMode="decimal"
        defaultValue={trimPrice(value)}
        className={inputClass}
      />
    </label>
  );

  return (
    <Card title="Name and pricing" description="Default prices in US dollars per million tokens. An API key may charge its own.">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save(new FormData(event.currentTarget));
        }}
        onChange={() => setSaved(false)}
        className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"
      >
        <label className="space-y-1 text-sm">
          <span>Display name</span>
          <input
            name="displayName"
            maxLength={200}
            placeholder={model.name}
            defaultValue={model.displayName ?? ""}
            className={inputClass}
          />
        </label>
        {price("inputPrice", "Input price", model.inputPricePerMillionUsd)}
        {price("outputPrice", "Output price", model.outputPricePerMillionUsd)}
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
