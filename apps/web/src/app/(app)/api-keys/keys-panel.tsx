"use client";

import { KeyRound, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { Button, Card, EmptyState, ErrorText, PageHeader } from "@/components/ui";
import { api, type ApiKey, type Customer, type IssuedApiKey, type ModelOption } from "@/lib/api";
import { KeyForm } from "./key-form";
import { Connect } from "./connect";
import { KeyRow } from "./key-row";
import { ModelChooser } from "./model-chooser";
import { NewSecret } from "./new-secret";

const fetchAll = () =>
  Promise.all([api<ApiKey[]>("/api-keys"), api<ModelOption[]>("/models"), api<Customer[]>("/customers")]);

export function KeysPanel() {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchAll>> | null>(null);
  const [chosen, setChosen] = useState(new Set<string>());
  const [editing, setEditing] = useState<ApiKey | "new" | null>(null);
  const [issued, setIssued] = useState<IssuedApiKey | null>(null);
  const [showRevoked, setShowRevoked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setData(await fetchAll()), []);

  useEffect(() => {
    fetchAll()
      .then(setData)
      .catch((cause: Error) => setError(cause.message));
  }, []);

  // Usage arrives as keys are used.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) fetchAll().then(setData, () => {});
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // Leaving the page would lose a key that has not been copied.
  useEffect(() => {
    if (!issued) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [issued]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError((cause as Error).message);
    }
    // Reload even after a failure: the key may have changed elsewhere.
    await load().catch(() => {});
    setBusy(false);
  }

  const [keys, models, customers] = data ?? [[], [], []];
  const shown = keys.filter((key) => showRevoked || !key.revokedAt);
  const revoked = keys.length - keys.filter((key) => !key.revokedAt).length;
  // One new key at a time: another would replace the one still on screen.
  const blocked = !data || busy || issued !== null;

  return (
    <>
      <PageHeader
        title="API Keys"
        description="Issue keys for your models and control what each one may do"
        actions={
          <Button variant="primary" disabled={blocked} onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden /> Create API key
          </Button>
        }
      />
      <ErrorText>{error}</ErrorText>
      {issued && (
        <NewSecret
          key={issued.id}
          issued={issued}
          onDone={() => {
            setIssued(null);
            setChosen(new Set());
          }}
        />
      )}
      {!data && !error && <p className="text-sm text-muted">Loading API keys…</p>}
      {data && (
        <ModelChooser
          models={models.filter((model) => model.enabled)}
          chosen={chosen}
          onChange={setChosen}
          disabled={blocked}
          onCreate={() => setEditing("new")}
        />
      )}
      {data && (
        <Card
          title="Keys"
          description="Usage updates every few seconds"
          action={
            revoked > 0 && (
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={showRevoked} onChange={(event) => setShowRevoked(event.target.checked)} />
                Show revoked ({revoked})
              </label>
            )
          }
        >
          {shown.length === 0 && (
            <EmptyState
              icon={KeyRound}
              title="No API keys"
              description="Tick one or more models above and create a key for a project or customer."
            />
          )}
          <ul className="divide-y divide-border">
            {shown.map((key) => (
              <KeyRow
                key={key.id}
                apiKey={key}
                models={models}
                busy={busy}
                blocked={blocked}
                onEdit={() => setEditing(key)}
                onPause={() => void run(() => api(`/api-keys/${key.id}`, { method: "PATCH", body: { enabled: !key.enabled } }))}
                onRegenerate={() => {
                  if (!window.confirm(`Regenerate ${key.name}? The current key stops working at once.`)) return;
                  void run(async () =>
                    setIssued(await api<IssuedApiKey>(`/api-keys/${key.id}/regenerate`, { method: "POST" })),
                  );
                }}
                onRevoke={() => {
                  if (!window.confirm(`Revoke ${key.name}? This cannot be undone.`)) return;
                  void run(() => api(`/api-keys/${key.id}/revoke`, { method: "POST" }));
                }}
              />
            ))}
          </ul>
        </Card>
      )}
      {data && data[1].every((model) => !model.enabled) && (
        <p className="text-sm text-muted">
          Select models in{" "}
          <Link href="/integrations" className="text-accent">
            Integrations
          </Link>{" "}
          first.
        </p>
      )}
      {data && <Connect model={models.find((model) => model.enabled)?.name} />}
      {editing && (
        <Modal
          title={editing === "new" ? "Create API key" : `Edit ${editing.name}`}
          description={editing === "new" ? undefined : `For ${editing.customer.name}`}
          onClose={() => setEditing(null)}
        >
          <KeyForm
            apiKey={editing === "new" ? undefined : editing}
            models={models}
            customers={customers}
            preselected={[...chosen]}
            onCancel={() => setEditing(null)}
            onSaved={async (created) => {
              // Show a new key first: a failed reload must not lose it.
              if (created) setIssued(created);
              setEditing(null);
              await load().catch((cause: Error) => setError(cause.message));
            }}
          />
        </Modal>
      )}
    </>
  );
}
