"use client";

import { useState } from "react";
import { Button, ErrorText, inputClass } from "@/components/ui";
import {
  api,
  type ApiKey,
  audiences,
  type Customer,
  type IssuedApiKey,
  type KeySettings,
  type ModelOption,
  trimPrice,
} from "@/lib/api";
import { CustomerFields, readCustomer } from "../customers/customer-fields";

const defaults: KeySettings = {
  temperature: 0.7,
  max_tokens: 2048,
  top_p: 0.9,
  top_k: 40,
  frequency_penalty: 0,
  presence_penalty: 0,
  timeout_ms: 60000,
  retry_attempts: 2,
  streaming: true,
};

const basic = [
  { key: "temperature", label: "Temperature", min: 0, max: 2, step: "any" },
  { key: "max_tokens", label: "Max tokens (ceiling)", min: 1, max: 1_000_000, step: 1 },
] as const;

const advanced = [
  { key: "timeout_ms", label: "Timeout (ms)", min: 1000, max: 600_000, step: 1 },
  { key: "retry_attempts", label: "Retry attempts", min: 0, max: 5, step: 1 },
  { key: "top_p", label: "Top P", min: 0, max: 1, step: "any" },
  { key: "top_k", label: "Top K", min: 0, max: 1000, step: 1 },
  { key: "frequency_penalty", label: "Frequency penalty", min: -2, max: 2, step: "any" },
  { key: "presence_penalty", label: "Presence penalty", min: -2, max: 2, step: "any" },
  { key: "seed", label: "Seed", step: 1 },
] as const;

const NEW = "new";

/** The fields of a customer being created along with the key. */
function ownerFields(form: FormData) {
  const fields = new FormData();
  for (const name of ["name", "type", "audience", "externalId"]) {
    fields.set(name, form.get(name) ?? "");
  }
  return fields;
}
const heading = "mb-2 text-sm font-semibold";

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** The date part of an expiry, in local time, as a date input wants it. */
const day = (value: string | null) => (value ? new Date(value).toLocaleDateString("en-CA") : "");

function readSettings(form: FormData): KeySettings {
  const numbers = [...basic, ...advanced]
    .map(({ key }) => [key, text(form, key)] as const)
    .filter(([, value]) => value !== "")
    .map(([key, value]) => [key, Number(value)]);
  const stop = text(form, "stop_sequences");
  let stopSequences: string[] | undefined;
  if (stop) {
    try {
      stopSequences = JSON.parse(stop) as string[];
    } catch {
      throw new Error('Stop sequences must be a JSON list, such as ["END"]');
    }
  }
  return {
    ...Object.fromEntries(numbers),
    stop_sequences: stopSequences,
    streaming: form.get("streaming") === "on",
  };
}

export function KeyForm({
  apiKey,
  models,
  customers,
  preselected = [],
  onSaved,
  onCancel,
}: {
  /** The key being edited; absent when creating one. */
  apiKey?: ApiKey;
  models: ModelOption[];
  customers: Customer[];
  preselected?: string[];
  onSaved: (issued?: IssuedApiKey) => Promise<void>;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState(
    () => new Set(apiKey ? apiKey.models.map((entry) => entry.modelId) : preselected),
  );
  const [owner, setOwner] = useState(customers[0]?.id ?? NEW);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const settings = apiKey?.settings ?? defaults;
  const options = models.filter((model) => model.enabled || selected.has(model.id));

  async function save(form: FormData) {
    setPending(true);
    setError(null);
    try {
      const expiry = text(form, "expiresAt");
      const body = {
        name: text(form, "keyName"),
        models: options
          .filter((model) => selected.has(model.id))
          .map(({ id }) => ({
            modelId: id,
            inputPricePerMillionUsd: text(form, `in-${id}`) || null,
            outputPricePerMillionUsd: text(form, `out-${id}`) || null,
          })),
        settings: readSettings(form),
        creditLimitUsd: text(form, "creditLimitUsd") || null,
        requestsPerMinute: Number(text(form, "requestsPerMinute")) || null,
        // Sent only when changed: an old expiry cannot be saved again.
        expiresAt:
          apiKey && expiry === day(apiKey.expiresAt)
            ? undefined
            : expiry
              ? new Date(`${expiry}T23:59:59`).toISOString()
              : null,
        ...(!apiKey && (owner === NEW ? { customer: readCustomer(ownerFields(form)) } : { customerId: owner })),
      };
      const saved = await api<IssuedApiKey>(apiKey ? `/api-keys/${apiKey.id}` : "/api-keys", {
        method: apiKey ? "PATCH" : "POST",
        body,
      });
      await onSaved(apiKey ? undefined : saved);
    } catch (cause) {
      setError((cause as Error).message);
      setPending(false);
    }
  }

  const input = (
    name: string,
    label: string,
    props: React.ComponentProps<"input">,
  ) => (
    <label className="space-y-1 text-sm">
      <span>{label}</span>
      <input name={name} className={inputClass} {...props} />
    </label>
  );

  const setting = (field: (typeof basic | typeof advanced)[number]) => (
    <div key={field.key} className="contents">
      {input(field.key, field.label, {
        type: "number",
        min: "min" in field ? field.min : undefined,
        max: "max" in field ? field.max : undefined,
        step: field.step,
        defaultValue: settings[field.key] ?? "",
        placeholder: "Provider default",
      })}
    </div>
  );

  const toggle = (id: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save(new FormData(event.currentTarget));
      }}
      className="space-y-5"
    >
      {input("keyName", "Key name", {
        required: true,
        maxLength: 120,
        defaultValue: apiKey?.name,
        placeholder: "e.g. Production",
      })}

      {!apiKey && (
        <fieldset className="space-y-3">
          <legend className={heading}>Who is it for?</legend>
          <select
            aria-label="Project or customer"
            value={owner}
            onChange={(event) => setOwner(event.target.value)}
            className={inputClass}
          >
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name} ({audiences[customer.audience]})
              </option>
            ))}
            <option value={NEW}>+ New project or customer</option>
          </select>
          {owner === NEW && (
            <div data-owner className="grid gap-3 sm:grid-cols-2">
              <CustomerFields />
            </div>
          )}
        </fieldset>
      )}

      <fieldset className="space-y-2 text-sm">
        <legend className={heading}>Allowed models</legend>
        {options.length === 0 && <p className="text-muted">No models selected yet. Choose some in Integrations.</p>}
        {options.map((model) => {
          const allowed = apiKey?.models.find((entry) => entry.modelId === model.id);
          const price = (value: string | null | undefined) => (value ? trimPrice(value) : "");
          return (
            <div key={model.id} className="rounded-lg border border-border p-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selected.has(model.id)}
                  onChange={(event) => toggle(model.id, event.target.checked)}
                />
                <span className="font-medium">{model.displayName ?? model.name}</span>
                <span className="text-muted">
                  {model.providerName}
                  {!model.enabled && " · no longer selected in Integrations"}
                </span>
              </label>
              {selected.has(model.id) && (
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {input(`in-${model.id}`, "Input price / 1M tokens ($)", {
                    inputMode: "decimal",
                    defaultValue: price(allowed?.inputPricePerMillionUsd),
                    placeholder: `Default ${trimPrice(model.inputPricePerMillionUsd)}`,
                  })}
                  {input(`out-${model.id}`, "Output price / 1M tokens ($)", {
                    inputMode: "decimal",
                    defaultValue: price(allowed?.outputPricePerMillionUsd),
                    placeholder: `Default ${trimPrice(model.outputPricePerMillionUsd)}`,
                  })}
                </div>
              )}
            </div>
          );
        })}
      </fieldset>

      <fieldset>
        <legend className={heading}>Limits</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {input("creditLimitUsd", "Credit ($)", {
            inputMode: "decimal",
            defaultValue: apiKey?.creditLimitUsd ? trimPrice(apiKey.creditLimitUsd) : "",
            placeholder: "Unlimited",
          })}
          {input("requestsPerMinute", "Requests per minute", {
            type: "number",
            min: 1,
            max: 100_000,
            defaultValue: apiKey?.requestsPerMinute ?? "",
            placeholder: "Unlimited",
          })}
          {input("expiresAt", "Expires after", { type: "date", defaultValue: day(apiKey?.expiresAt ?? null) })}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className={heading}>Response settings</legend>
        <div className="grid gap-3 sm:grid-cols-2">{basic.map(setting)}</div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="streaming" defaultChecked={settings.streaming ?? true} />
          Allow streaming
        </label>
        <details>
          <summary className="cursor-pointer text-sm text-accent">Advanced</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {advanced.map(setting)}
            {input("stop_sequences", "Stop sequences (JSON list)", {
              defaultValue: settings.stop_sequences?.length ? JSON.stringify(settings.stop_sequences) : "",
              placeholder: '["END"]',
            })}
          </div>
        </details>
      </fieldset>

      <ErrorText>{error}</ErrorText>
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : apiKey ? "Save changes" : "Generate key"}
        </Button>
      </div>
    </form>
  );
}
