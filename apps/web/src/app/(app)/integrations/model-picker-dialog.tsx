"use client";

import { ExternalLink, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { Button, ErrorText, inputClass } from "@/components/ui";
import { api, formatSize, type Library, type Model, type Provider } from "@/lib/api";

interface Option {
  name: string;
  label: string;
  sizeBytes: number | null;
  /** Known to the provider. Ollama must download a model that is not. */
  model?: Model;
}

const SHOWN = 100;

const withTag = (name: string) => (name.includes(":") ? name : `${name}:latest`);

function buildOptions(models: Model[], library: Library | null, typed: string[]) {
  const options = new Map<string, Option>();
  for (const { name, label, sizeBytes } of library?.suggestions ?? []) {
    options.set(name, { name, label, sizeBytes });
  }
  for (const name of typed) {
    if (!options.has(name)) options.set(name, { name, label: name, sizeBytes: null });
  }
  for (const model of models) {
    // Models gone from the provider are listed only if still selected.
    if (!model.installed && !model.enabled) continue;
    const known = options.get(model.name);
    options.set(model.name, {
      name: model.name,
      label: known?.label ?? model.displayName ?? model.name,
      sizeBytes: model.sizeBytes ? Number(model.sizeBytes) : (known?.sizeBytes ?? null),
      model: model.installed || !library ? model : undefined,
    });
  }
  return [...options.values()];
}

export function ModelPickerDialog({
  provider,
  onClose,
}: {
  provider: Provider;
  onClose: () => void;
}) {
  const isOllama = provider.type === "ollama";
  const path = `/providers/${provider.id}`;
  const [data, setData] = useState<{ models: Model[]; library: Library | null } | null>(null);
  const [picked, setPicked] = useState(new Map<string, boolean>());
  const [typed, setTyped] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api<Model[]>(`${path}/models`),
      isOllama ? api<Library>(`${path}/library`) : null,
    ])
      .then(([models, library]) => setData({ models, library }))
      .catch((cause: Error) => setError(cause.message));
  }, [path, isOllama]);

  const library = data?.library ?? null;
  const options = data ? buildOptions(data.models, library, typed) : [];
  const wasSelected = (option: Option) => option.model?.enabled ?? false;
  const isSelected = (option: Option) => picked.get(option.name) ?? wasSelected(option);
  const room = library?.capacity ? library.capacity.freeDiskBytes - library.reserveBytes : Infinity;

  const changes = options.filter((option) => isSelected(option) !== wasSelected(option));
  const toDownload = changes.filter((option) => !option.model);
  const downloadBytes = toDownload.reduce((sum, option) => sum + (option.sizeBytes ?? 0), 0);
  const tooMuch = downloadBytes > room;

  const matches = options
    .filter((option) => `${option.name} ${option.label}`.toLowerCase().includes(query.toLowerCase()))
    // Selected first, so they stay in view in a long list.
    .sort((a, b) => Number(wasSelected(b)) - Number(wasSelected(a)));

  function addTyped() {
    const name = custom.trim().toLowerCase();
    if (!name) return;
    const full = withTag(name);
    setTyped((names) => [...names, full]);
    setPicked((current) => new Map(current).set(full, true));
    setCustom("");
    setQuery("");
  }

  async function save() {
    setPending(true);
    setError(null);
    try {
      for (const option of changes) {
        if (option.model) {
          await api(`/models/${option.model.id}`, {
            method: "PATCH",
            body: { enabled: isSelected(option) },
          });
        } else {
          await api(`${path}/downloads`, { method: "POST", body: { name: option.name } });
        }
      }
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
      // Some changes may have been made: show where things stand.
      const models = await api<Model[]>(`${path}/models`).catch(() => null);
      if (models) setData({ models, library });
      setPending(false);
    }
  }

  const note = (option: Option) => {
    if (!isOllama) return option.model?.contextLength ? `${option.model.contextLength.toLocaleString("en-US")} context` : "";
    if (option.model) return `Downloaded · ${formatSize(option.sizeBytes)}`;
    if (!option.sizeBytes) return "Will be downloaded";
    if (option.sizeBytes > room) return `${formatSize(option.sizeBytes)} · not enough disk space`;
    const heavy = library?.capacity && option.sizeBytes > library.capacity.memoryBytes * 0.6;
    return `Download ${formatSize(option.sizeBytes)}${heavy ? " · may run slowly on this machine" : ""}`;
  };

  return (
    <Modal title={`Select models — ${provider.name}`} description="Choose one or more." onClose={onClose}>
      <div className="space-y-4">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search models"
          placeholder="Search models"
          className={inputClass}
        />
        {!data && !error && <p className="text-sm text-muted">Loading models…</p>}
        {data && (
          <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {matches.slice(0, SHOWN).map((option) => (
              <li key={option.name}>
                <label className="flex items-center gap-3 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={isSelected(option)}
                    disabled={!option.model && !!option.sizeBytes && option.sizeBytes > room}
                    onChange={(event) =>
                      setPicked((current) => new Map(current).set(option.name, event.target.checked))
                    }
                  />
                  <span className="min-w-0">
                    <span className="block font-medium break-all">{option.label}</span>
                    <span className="block text-xs text-muted">
                      {[option.label !== option.name && option.name, note(option)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </label>
              </li>
            ))}
            {matches.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted">No matching models.</li>}
          </ul>
        )}
        {matches.length > SHOWN && (
          <p className="text-xs text-muted">
            Showing {SHOWN} of {matches.length}. Search to narrow the list.
          </p>
        )}
        {isOllama && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              addTyped();
            }}
            className="space-y-1 text-sm"
          >
            <label htmlFor="custom-model" className="font-medium">
              Add another model by name
            </label>
            <div className="flex gap-2">
              <input
                id="custom-model"
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                placeholder="e.g. qwen3:8b"
                spellCheck={false}
                className={inputClass}
              />
              <Button type="submit" disabled={!data || !custom.trim()}>
                <Plus className="size-4" aria-hidden /> Add
              </Button>
            </div>
            <a
              href="https://ollama.com/search"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-accent"
            >
              Find names on ollama.com <ExternalLink className="size-3" aria-hidden />
            </a>
          </form>
        )}
        {library?.capacity && (
          <p className="text-xs text-muted">
            {formatSize(library.capacity.freeDiskBytes)} disk free ({formatSize(library.reserveBytes)} kept spare) ·{" "}
            {Math.round(library.capacity.memoryBytes / 2 ** 30)} GB memory
          </p>
        )}
        <ErrorText>{tooMuch ? "These downloads do not fit on the disk together." : error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={pending || tooMuch || changes.length === 0} onClick={() => void save()}>
            {pending
              ? "Saving…"
              : toDownload.length
                ? `Save and download ${toDownload.length}${downloadBytes ? ` (${formatSize(downloadBytes)}${toDownload.some((o) => !o.sizeBytes) ? "+" : ""})` : ""}`
                : "Save selection"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
