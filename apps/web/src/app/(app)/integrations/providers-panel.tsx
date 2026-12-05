"use client";

import { KeyRound, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { api, type Provider } from "@/lib/api";
import { ConnectDialog } from "./connect-dialog";
import { ModelPickerDialog } from "./model-picker-dialog";
import { ProviderCard } from "./provider-card";

export function ProvidersPanel() {
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);

  const load = useCallback(async () => {
    setProviders(await api<Provider[]>("/providers"));
    setError(null);
  }, []);
  const reload = () => load().catch((cause: Error) => setError(cause.message));

  useEffect(() => {
    api<Provider[]>("/providers")
      .then(setProviders)
      .catch((cause: Error) => setError(cause.message));
  }, []);

  const connect = (variant: "primary" | "secondary") => (
    <Button variant={variant} onClick={() => setConnecting(true)}>
      <Plus className="size-4" aria-hidden /> Connect Provider
    </Button>
  );
  const picked = providers?.find((provider) => provider.id === picking);

  return (
    <>
      <PageHeader
        title="Integrations"
        description="Connect your AI providers and choose the models to use"
        actions={connect("primary")}
      />
      {error && (
        <Card title="Providers could not be loaded" description={error}>
          <Button onClick={() => void reload()}>Try again</Button>
        </Card>
      )}
      {!providers && !error && <p className="text-sm text-muted">Loading providers…</p>}
      {providers?.length === 0 && (
        <div className="rounded-xl border border-dashed border-border">
          <EmptyState
            icon={KeyRound}
            title="No providers connected"
            description="Connect your first provider to choose its models."
            action={connect("secondary")}
          />
        </div>
      )}
      {providers?.map((provider) => (
        <ProviderCard
          key={provider.id}
          provider={provider}
          onChanged={load}
          onSelectModels={() => setPicking(provider.id)}
        />
      ))}
      {connecting && (
        <ConnectDialog
          onClose={() => setConnecting(false)}
          onConnected={async (provider) => {
            await load();
            setConnecting(false);
            setPicking(provider.id);
          }}
        />
      )}
      {picked && (
        <ModelPickerDialog
          provider={picked}
          onClose={() => {
            setPicking(null);
            void reload();
          }}
        />
      )}
    </>
  );
}
