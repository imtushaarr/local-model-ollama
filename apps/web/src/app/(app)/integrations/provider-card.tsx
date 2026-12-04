"use client";

import { Activity, KeyRound, ListChecks, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, inputClass } from "@/components/ui";
import { api, type Download, formatSize, type Model, type Provider } from "@/lib/api";
import { Downloads } from "./downloads";

const health = {
  healthy: { label: "Connected", dot: "bg-emerald-500" },
  unhealthy: { label: "Unhealthy", dot: "bg-red-500" },
  unknown: { label: "Not checked", dot: "bg-muted" },
};

export function ProviderCard({
  provider,
  onChanged,
  onSelectModels,
}: {
  provider: Provider;
  onChanged: () => Promise<void>;
  onSelectModels: () => void;
}) {
  const isOllama = provider.type === "ollama";
  const path = `/providers/${provider.id}`;
  const [models, setModels] = useState<Model[] | null>(null);
  const [downloads, setDownloads] = useState<Download[]>([]);
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    // Downloads first: one that has just finished is then among the models.
    const downloading = isOllama ? await api<Download[]>(`${path}/downloads`) : [];
    return [downloading, await api<Model[]>(`${path}/models`)] as const;
  }, [path, isOllama]);

  const show = useCallback(([downloading, found]: Awaited<ReturnType<typeof fetchAll>>) => {
    setDownloads(downloading);
    setModels(found);
  }, []);

  // Reloaded when the provider changes, which includes closing the model picker.
  useEffect(() => {
    fetchAll()
      .then(show)
      .catch((cause: Error) => setError(cause.message));
  }, [fetchAll, show, provider]);

  const active = downloads.some((download) => download.status !== "failed");
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => void fetchAll().then(show, () => {}), 1500);
    return () => clearInterval(timer);
  }, [active, fetchAll, show]);

  async function run(label: string, action: () => Promise<unknown>) {
    setBusy(label);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError((cause as Error).message);
    }
    // Reload even after a failure: the API records why a provider failed.
    await onChanged().catch(() => {});
    setBusy(null);
  }

  const post = (suffix: string) => api(`${path}${suffix}`, { method: "POST" });
  const status = health[provider.healthStatus];
  const problem = error ?? provider.lastError;
  const selected = models?.filter((model) => model.enabled);

  return (
    <Card
      title={provider.name}
      description={isOllama ? `Ollama (Local) · ${provider.baseUrl}` : `${provider.type} · key stored encrypted`}
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy !== null} onClick={onSelectModels}>
            <ListChecks className="size-4" aria-hidden /> Select models
          </Button>
          <Button disabled={busy !== null} onClick={() => run("check", () => post("/check"))}>
            <Activity className="size-4" aria-hidden />
            {busy === "check" ? "Checking…" : "Check"}
          </Button>
          <Button disabled={busy !== null} onClick={() => run("sync", () => post("/sync"))}>
            <RefreshCw className="size-4" aria-hidden />
            {busy === "sync" ? "Refreshing…" : "Refresh"}
          </Button>
          {!isOllama && (
            <Button disabled={busy !== null} onClick={() => setReplacing(!replacing)}>
              <KeyRound className="size-4" aria-hidden /> Replace key
            </Button>
          )}
          <Button
            disabled={busy !== null}
            aria-label={`Remove ${provider.name}`}
            onClick={() => {
              if (!window.confirm(`Remove ${provider.name} and its models?`)) return;
              void run("remove", () => api(path, { method: "DELETE" }));
            }}
          >
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      }
    >
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`size-2 rounded-full ${status.dot}`} aria-hidden />
        {status.label}
        {provider.lastCheckedAt && (
          <span className="text-muted">· checked {new Date(provider.lastCheckedAt).toLocaleString()}</span>
        )}
      </p>
      {problem && (
        <p role="alert" className="mt-2 text-sm text-red-500">
          {problem}
        </p>
      )}
      {replacing && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const apiKey = new FormData(event.currentTarget).get("apiKey");
            void run("key", async () => {
              await api(path, { method: "PATCH", body: { apiKey } });
              await post("/check");
              setReplacing(false);
            });
          }}
          className="mt-4 flex gap-2"
        >
          <input
            name="apiKey"
            type="password"
            required
            autoComplete="off"
            aria-label="New API key"
            placeholder="New API key"
            className={inputClass}
          />
          <Button type="submit" disabled={busy !== null}>
            Save key
          </Button>
        </form>
      )}
      <Downloads
        downloads={downloads}
        onRetry={(name) => run("retry", () => api(`${path}/downloads`, { method: "POST", body: { name } }))}
        onRemove={(name) =>
          run("cancel", () => api(`${path}/downloads?name=${encodeURIComponent(name)}`, { method: "DELETE" }))
        }
      />
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              {["Selected model", "Max context", "Size", "Actions"].map((column) => (
                <th key={column} scope="col" className="px-2 py-2 font-medium whitespace-nowrap">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {selected?.map((model) => (
              <tr key={model.id} className="border-b border-border last:border-0">
                <td className="px-2 py-3">
                  <span className="font-mono">{model.name}</span>
                  {model.displayName && <span className="block text-xs text-muted">{model.displayName}</span>}
                  {!model.installed && <span className="block text-xs text-red-500">No longer available</span>}
                </td>
                <td className="px-2 py-3 whitespace-nowrap">{model.contextLength?.toLocaleString("en-US") ?? "—"}</td>
                <td className="px-2 py-3 whitespace-nowrap">{formatSize(model.sizeBytes)}</td>
                <td className="px-2 py-3">
                  <div className="flex items-center gap-3">
                    <Link
                      href={`/integrations/models/${model.id}`}
                      aria-label={`Settings for ${model.name}`}
                      className="text-accent hover:underline"
                    >
                      Settings
                    </Link>
                    <Button
                      disabled={busy !== null}
                      aria-label={`Remove ${model.name} from selection`}
                      onClick={() =>
                        run("remove-model", () => api(`/models/${model.id}`, { method: "PATCH", body: { enabled: false } }))
                      }
                    >
                      Remove
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {!selected?.length && (
              <tr>
                <td colSpan={4} className="px-2 py-6 text-center text-muted">
                  {selected ? "No models selected yet." : "Loading models…"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
