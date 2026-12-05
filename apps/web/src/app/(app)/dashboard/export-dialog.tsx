"use client";

import { Download, FileText } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "@/components/modal";
import { Button, ErrorText, inputClass } from "@/components/ui";
import { api, type ApiKey, type Customer, downloadCsv } from "@/lib/api";

/** A date as a date input wants it, in the browser's own time zone. */
const day = (date: Date) => date.toLocaleDateString("en-CA");

function periods() {
  const now = new Date();
  const month = (offset: number, date: number) => new Date(now.getFullYear(), now.getMonth() + offset, date);
  return {
    "This month": { from: day(month(0, 1)), to: day(now) },
    // Day 0 of a month is the last day of the one before.
    "Last month": { from: day(month(-1, 1)), to: day(month(0, 0)) },
  };
}

export function ExportDialog({ format, onClose }: { format: "csv" | "pdf"; onClose: () => void }) {
  const pdf = format === "pdf";
  const [range, setRange] = useState(() => periods()["This month"]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [keySeriesId, setKeySeriesId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<Customer[]>("/customers"), api<ApiKey[]>("/api-keys")]).then(
      ([foundCustomers, foundKeys]) => {
        setCustomers(foundCustomers);
        setKeys(foundKeys);
      },
      (cause: Error) => setError(cause.message),
    );
  }, []);

  // One choice for a key and its replacements, under the newest name: keys arrive newest first.
  const lines = new Map<string, ApiKey>();
  for (const key of keys) {
    if ((!customerId || key.customerId === customerId) && !lines.has(key.seriesId)) lines.set(key.seriesId, key);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const contents = String(new FormData(event.currentTarget).get("contents"));
    const query = new URLSearchParams({
      ...range,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...(customerId && { customerId }),
      ...(keySeriesId && { keySeriesId }),
    });
    setError(null);
    setMessage("");
    if (pdf) {
      // Its own tab, so that the dashboard stays as it is.
      window.open(`/report?${query}`, "_blank", "noopener");
      return;
    }
    query.set("contents", contents);
    setBusy(true);
    try {
      const rows = await downloadCsv(`/dashboard/export?${query}`);
      setMessage(
        rows === 0
          ? "No requests match, so nothing was downloaded."
          : `Downloaded ${rows.toLocaleString("en-US")} ${rows === 1 ? "line" : "lines"}.`,
      );
    } catch (cause) {
      setError((cause as Error).message);
    }
    setBusy(false);
  }

  const date = (name: "from" | "to", label: string) => (
    <label className="block text-sm font-medium">
      {label}
      <input
        type="date"
        className={`${inputClass} mt-1`}
        value={range[name]}
        min={name === "to" ? range.from : undefined}
        max={name === "from" ? range.to : undefined}
        onChange={(event) => setRange({ ...range, [name]: event.target.value })}
        required
      />
    </label>
  );

  return (
    <Modal
      title={pdf ? "Export PDF" : "Export CSV"}
      description={pdf ? "A usage report to print or save as PDF" : "Opens in Excel, Numbers or Google Sheets"}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-2">
          {Object.entries(periods()).map(([label, value]) => (
            <Button key={label} onClick={() => setRange(value)}>{label}</Button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {date("from", "From")}
          {date("to", "To (included)")}
        </div>
        <label className="block text-sm font-medium">
          Customer
          <select
            className={`${inputClass} mt-1`}
            value={customerId}
            onChange={(event) => {
              setCustomerId(event.target.value);
              setKeySeriesId("");
            }}
          >
            <option value="">All customers</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>{customer.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          API key
          <select className={`${inputClass} mt-1`} value={keySeriesId} onChange={(event) => setKeySeriesId(event.target.value)}>
            <option value="">All keys</option>
            {[...lines.values()].map((key) => (
              <option key={key.seriesId} value={key.seriesId}>
                {key.name} ({key.customer.name})
              </option>
            ))}
          </select>
        </label>
        {!pdf && (
          <label className="block text-sm font-medium">
            Contents
            <select className={`${inputClass} mt-1`} name="contents" defaultValue="summary">
              <option value="summary">Totals per customer, key and model (for billing)</option>
              <option value="requests">Every request, one per line</option>
            </select>
          </label>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Close</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {pdf ? <FileText className="size-4" aria-hidden /> : <Download className="size-4" aria-hidden />}
            {pdf ? "Open report" : busy ? "Preparing…" : "Download"}
          </Button>
        </div>
        <p role="status" className="text-sm text-muted">{message}</p>
        <ErrorText>{error}</ErrorText>
      </form>
    </Modal>
  );
}
