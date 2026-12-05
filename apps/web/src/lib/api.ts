/** Calls the Exorai API. Changes are always sent as JSON, which it requires. */
export async function api<T>(
  path: string,
  { method = "GET", body }: { method?: string; body?: unknown } = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    cache: "no-store",
    headers: method === "GET" ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);

  if (!response) throw new Error("Could not reach the Exorai API");
  // The session ended. A wrong password is the login form's own business.
  if (response.status === 401 && path !== "/auth/sign-in") {
    // A full load on purpose: it drops everything the last session had in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = data?.message && [data.message].flat().join(". ");
    throw new Error(message || `The API request failed (HTTP ${response.status})`);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** Fetches a file from the API and hands it to the browser to save. */
export async function downloadCsv(path: string) {
  const response = await fetch(`/api${path}`, { cache: "no-store" }).catch(() => null);
  if (!response) throw new Error("Could not reach the Exorai API");
  if (response.status === 401) {
    // A full load on purpose: it drops everything the last session had in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
    throw new Error([data?.message ?? `The download failed (HTTP ${response.status})`].flat().join(". "));
  }
  const rows = Number(response.headers.get("x-row-count"));
  if (rows === 0) return 0;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "exorai.csv";
  link.click();
  // Not at once: some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return rows;
}

export interface Provider {
  id: string;
  type: string;
  name: string;
  baseUrl: string | null;
  healthStatus: "unknown" | "healthy" | "unhealthy";
  lastCheckedAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface Model {
  id: string;
  name: string;
  displayName: string | null;
  enabled: boolean;
  installed: boolean;
  capabilities: string[];
  contextLength: number | null;
  sizeBytes: string | null;
}

export interface ProviderOptions {
  num_ctx?: number;
  keep_alive?: string;
  repeat_penalty?: number;
}

export interface ModelDetail extends Model {
  providerName: string;
  providerType: string;
  providerOptions: ProviderOptions;
  inputPricePerMillionUsd: string;
  outputPricePerMillionUsd: string;
}

export type ModelOption = ModelDetail;

export const audiences = {
  internal: "Internal",
  external: "External",
  personal: "Personal use",
};

export const customerTypes = {
  application: "Application",
  project: "Project",
  external_consumer: "External API consumer",
};

export interface Customer {
  id: string;
  name: string;
  type: keyof typeof customerTypes;
  audience: keyof typeof audiences;
  externalId: string | null;
  enabled: boolean;
}

export interface KeySettings {
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  top_k?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop_sequences?: string[];
  seed?: number | null;
  timeout_ms?: number;
  retry_attempts?: number;
  streaming?: boolean;
}

export interface AllowedModel {
  modelId: string;
  inputPricePerMillionUsd: string | null;
  outputPricePerMillionUsd: string | null;
}

export const keyStatuses = {
  active: "Active",
  paused: "Paused",
  out_of_credit: "Out of credit",
  customer_disabled: "Owner disabled",
  expired: "Expired",
  revoked: "Revoked",
};

export interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  status: keyof typeof keyStatuses;
  enabled: boolean;
  customerId: string;
  /** Shared by a key and those it replaced or was replaced by. */
  seriesId: string;
  customer: Customer;
  models: AllowedModel[];
  settings: KeySettings;
  creditLimitUsd: string | null;
  spentUsd: string;
  requests: number;
  inputTokens: string;
  outputTokens: string;
  requestsPerMinute: number | null;
  expiresAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

/** Returned only when a key is created or regenerated. */
export interface IssuedApiKey extends ApiKey {
  key: string;
}

export interface CatalogEntry {
  type: string;
  label: string;
  needsKey: boolean;
  keyVerified: boolean;
  available: boolean;
}

export interface Library {
  suggestions: { name: string; label: string; sizeBytes: number }[];
  capacity: { freeDiskBytes: number; memoryBytes: number } | null;
  reserveBytes: number;
}

export interface Download {
  name: string;
  status: "queued" | "downloading" | "failed";
  totalBytes: number;
  completedBytes: number;
  error: string | null;
}

export const formatSize = (bytes: number | string | null) =>
  bytes ? `${(Number(bytes) / 1e9).toFixed(1)} GB` : "—";

/** "12.50000000" is stored; "12.5" is easier to read. */
export const trimPrice = (price: string) => price.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");

export interface Usage {
  requests: number;
  failed: number;
  inputTokens: string;
  outputTokens: string;
  costUsd: string;
}

export interface UsageGroup extends Usage {
  id: string;
  name: string;
  detail: string;
}

export interface RecentRequest {
  id: string;
  occurredAt: string;
  model: string;
  provider: string;
  customer: string | null;
  apiKey: string | null;
  status: "success" | "error" | "timeout" | "cancelled";
  httpStatus: number | null;
  errorMessage: string | null;
  latencyMs: number | null;
  inputTokens: string;
  outputTokens: string;
  costUsd: string;
}

export interface Dashboard {
  from: string;
  to: string;
  days: number;
  timezone: string;
  totals: Usage & { averageLatencyMs: number | null };
  month: { spentUsd: string; forecastUsd: string };
  daily: (Usage & { date: string })[];
  byModel: UsageGroup[];
  byCustomer: UsageGroup[];
  byKey: UsageGroup[];
  recent: RecentRequest[];
}

export const budgetPeriods = { daily: "Daily", weekly: "Weekly", monthly: "Monthly" };

export interface Budget {
  id: string;
  name: string;
  period: keyof typeof budgetPeriods;
  thresholdUsd: string;
  spentUsd: string;
  enabled: boolean;
  status: "ok" | "near" | "exceeded";
}

export type Warning = { id: string; severity: "critical" | "warning"; name: string } & (
  | { kind: "credit"; owner: string; spentUsd: string; limitUsd: string }
  | { kind: "expiry"; owner: string; expiresAt: string; expired: boolean }
  | { kind: "failures"; owner: string; failed: number; requests: number; lastError: string | null }
  | { kind: "budget"; period: Budget["period"]; spentUsd: string; limitUsd: string }
);

export interface Alerts {
  warnings: Warning[];
  budgets: Budget[];
}

export const fetchAlerts = () =>
  api<Alerts>(`/alerts?${new URLSearchParams({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })}`);

export interface Switch {
  id: string;
  keyName: string;
  customerName: string;
  current: { name: string; providerName: string; costUsd: string };
  suggested: { name: string; providerName: string; costUsd: string };
  savingUsd: string;
  savingPercent: number;
  requests: number;
  missing: string[];
  capabilitiesUnknown: boolean;
  allowedOnKey: boolean;
}

export interface Optimization {
  days: number;
  requests: number;
  potentialSavingUsd: string;
  switches: Switch[];
  thinking: { id: string; keyName: string; customerName: string; model: string; averageOutputTokens: number }[];
  unpriced: { id: string; name: string; providerName: string }[];
  models: {
    id: string;
    name: string;
    providerName: string;
    capabilities: string[];
    sizeBytes: string | null;
    inputPricePerMillionUsd: string;
    outputPricePerMillionUsd: string;
    priced: boolean;
    requests: number;
    averageOutputTokens: number | null;
    outputTokensPerSecond: number | null;
  }[];
}

export interface Report {
  organization: string;
  customer: string | null;
  apiKey: string | null;
  from: string;
  to: string;
  timezone: string;
  lines: {
    customer: string | null;
    key: string | null;
    provider: string;
    model: string;
    requests: number;
    failed: number;
    input: string;
    output: string;
    cost: string;
  }[];
  totals: { requests: number; failed: number; inputTokens: number; outputTokens: number; costUsd: string };
}
