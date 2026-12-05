"use client";

import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { Button, ErrorText, inputClass } from "@/components/ui";
import { api, type CatalogEntry, type Provider } from "@/lib/api";

/** Only in development is an Ollama on this computer reachable without being allowed first. */
const ollama =
  process.env.NODE_ENV === "development"
    ? { address: "http://127.0.0.1:11434", hint: "Ollama on your own machine needs no API key." }
    : { address: "", hint: "Enter a public address, or one this server’s operator has allowed. No API key is needed." };

export function ConnectDialog({
  onClose,
  onConnected,
}: {
  onClose: () => void;
  onConnected: (provider: Provider) => Promise<void>;
}) {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [type, setType] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<CatalogEntry[]>("/providers/catalog")
      .then(setCatalog)
      .catch((cause: Error) => setError(cause.message));
  }, []);

  const chosen = catalog.find((entry) => entry.type === type);
  const ready = chosen && (!chosen.needsKey || apiKey.trim() !== "");

  async function connect(form: FormData) {
    if (!chosen) return;
    setPending(true);
    setError(null);
    try {
      const name = String(form.get("name")).trim() || undefined;
      const provider = await api<Provider>("/providers", {
        method: "POST",
        body: chosen.needsKey
          ? { type, name, apiKey }
          : { type, name, baseUrl: form.get("baseUrl") },
      });
      // A hosted provider arrives with its models. A failed Ollama sync is
      // shown on its card, with a retry.
      if (!chosen.needsKey) {
        await api(`/providers/${provider.id}/sync`, { method: "POST" }).catch(() => {});
      }
      await onConnected(provider);
    } catch (cause) {
      setError((cause as Error).message);
      setPending(false);
    }
  }

  return (
    <Modal
      title="Connect a Provider"
      description="Choose a provider to start using its models."
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void connect(new FormData(event.currentTarget));
        }}
        className="space-y-4"
      >
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Provider</span>
          <select
            required
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setApiKey("");
              setError(null);
            }}
            className={inputClass}
          >
            <option value="" disabled>
              Select a provider
            </option>
            {catalog
              .filter((entry) => entry.available)
              .map((entry) => (
                <option key={entry.type} value={entry.type}>
                  {entry.label}
                </option>
              ))}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Display Name (optional)</span>
          <input name="name" maxLength={120} placeholder="e.g. Production" className={inputClass} />
        </label>
        {chosen && !chosen.needsKey ? (
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Address</span>
            <input
              name="baseUrl"
              type="url"
              required
              defaultValue={ollama.address}
              placeholder="https://ollama.example.com"
              className={inputClass}
            />
            <span className="block text-muted">{ollama.hint}</span>
          </label>
        ) : (
          <div className="space-y-1 text-sm">
            <label htmlFor="provider-key" className="font-medium">
              API Key
            </label>
            <div className="flex gap-2">
              <input
                id="provider-key"
                type={visible ? "text" : "password"}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="sk-…"
                className={inputClass}
              />
              <Button aria-label={visible ? "Hide key" : "Show key"} onClick={() => setVisible(!visible)}>
                {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </Button>
            </div>
            <p className="text-muted">Your API key is encrypted before storage and never shown again.</p>
            {chosen && !chosen.keyVerified && (
              <p className="text-muted">
                {chosen.label} offers no way to check a key, so a wrong one shows up only when first used.
              </p>
            )}
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!ready || pending}>
            {pending ? "Connecting…" : "Connect Provider"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
