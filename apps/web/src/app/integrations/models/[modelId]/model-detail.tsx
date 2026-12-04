"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, ErrorText, PageHeader } from "@/components/ui";
import { api, type ModelDetail } from "@/lib/api";
import { MachineSettings } from "./machine-settings";
import { ModelSettings } from "./model-settings";

const fetchModel = (modelId: string) => api<ModelDetail>(`/models/${modelId}`);

export function ModelDetailView({ modelId }: { modelId: string }) {
  const [model, setModel] = useState<ModelDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setModel(await fetchModel(modelId)), [modelId]);

  useEffect(() => {
    fetchModel(modelId)
      .then(setModel)
      .catch((cause: Error) => setError(cause.message));
  }, [modelId]);

  const back = (
    <Link href="/integrations" className="inline-flex items-center gap-1 text-sm text-accent">
      <ArrowLeft className="size-4" aria-hidden /> Integrations
    </Link>
  );

  if (!model) {
    return (
      <>
        {back}
        {error ? <ErrorText>{error}</ErrorText> : <p className="text-sm text-muted">Loading model…</p>}
      </>
    );
  }

  async function toggle(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api(`/models/${modelId}`, { method: "PATCH", body: { enabled } });
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      {back}
      <PageHeader
        title={model.displayName ?? model.name}
        description={`${model.name} · ${model.providerName} · ${model.enabled ? "Selected" : "Not selected"}${model.installed ? "" : " · not available"}`}
        actions={
          <Button
            variant={model.enabled ? "secondary" : "primary"}
            disabled={busy || (!model.enabled && !model.installed)}
            onClick={() => void toggle(!model.enabled)}
          >
            {model.enabled ? "Remove from selection" : "Select model"}
          </Button>
        }
      />
      <ErrorText>{error}</ErrorText>
      <ModelSettings model={model} onSaved={load} />
      {model.providerType === "ollama" && (
        <MachineSettings key={JSON.stringify(model.providerOptions)} model={model} onSaved={load} />
      )}
      <p className="text-sm text-muted">
        Temperature, response length, limits and credit are set on each{" "}
        <Link href="/api-keys" className="text-accent">
          API key
        </Link>
        .
      </p>
    </>
  );
}
