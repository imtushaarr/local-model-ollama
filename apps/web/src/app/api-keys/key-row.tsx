import { Button } from "@/components/ui";
import { type ApiKey, audiences, keyStatuses, type ModelOption, trimPrice } from "@/lib/api";

const count = (value: string | number) => Number(value).toLocaleString("en-US");
const date = (value: string) => new Date(value).toLocaleDateString();
const dollars = (value: string) => `$${trimPrice(Number(value).toFixed(8))}`;

export function KeyRow({
  apiKey,
  models,
  busy,
  blocked,
  onEdit,
  onPause,
  onRegenerate,
  onRevoke,
}: {
  apiKey: ApiKey;
  models: ModelOption[];
  busy: boolean;
  blocked: boolean;
  onEdit: () => void;
  onPause: () => void;
  onRegenerate: () => void;
  onRevoke: () => void;
}) {
  const { name, customer, status, creditLimitUsd, spentUsd, requestsPerMinute, expiresAt } = apiKey;
  const allowed = apiKey.models.map(({ modelId }) => {
    const model = models.find((option) => option.id === modelId);
    if (!model) return "unknown model";
    return `${model.displayName ?? model.name}${model.enabled ? "" : " (not selected)"}`;
  });

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0 space-y-1">
        <p className="font-medium">
          {name}
          <span
            className={`ml-2 rounded-full bg-raised px-2 py-0.5 text-xs ${status === "active" ? "text-accent" : "text-muted"}`}
          >
            {keyStatuses[status]}
          </span>
        </p>
        <p className="text-sm">
          {customer.name} <span className="text-muted">· {audiences[customer.audience]}</span>
        </p>
        <p className="text-sm text-muted">
          <code>{apiKey.keyPrefix}…</code> · created {date(apiKey.createdAt)}
          {apiKey.revokedAt && ` · revoked ${date(apiKey.revokedAt)}`}
        </p>
        <p className="text-sm text-muted">{allowed.length ? allowed.join(", ") : "No models allowed"}</p>
        <p className="text-sm text-muted">
          {creditLimitUsd === null
            ? `Spent ${dollars(spentUsd)} · unlimited credit`
            : `Spent ${dollars(spentUsd)} of ${dollars(creditLimitUsd)}`}
          {requestsPerMinute && ` · ${requestsPerMinute}/min`}
          {expiresAt && ` · expires ${date(expiresAt)}`}
        </p>
        <p className="text-sm text-muted">
          {count(apiKey.requests)} {apiKey.requests === 1 ? "request" : "requests"} · {count(apiKey.inputTokens)} tokens in ·{" "}
          {count(apiKey.outputTokens)} out
        </p>
      </div>
      {!apiKey.revokedAt && (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} aria-label={`Edit ${name}`} onClick={onEdit}>
            Edit
          </Button>
          <Button disabled={busy} aria-label={`${apiKey.enabled ? "Pause" : "Resume"} ${name}`} onClick={onPause}>
            {apiKey.enabled ? "Pause" : "Resume"}
          </Button>
          <Button disabled={blocked} aria-label={`Regenerate ${name}`} onClick={onRegenerate}>
            Regenerate
          </Button>
          <Button disabled={busy} aria-label={`Revoke ${name}`} onClick={onRevoke}>
            Revoke
          </Button>
        </div>
      )}
    </li>
  );
}
