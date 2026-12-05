"use client";

import { Plus, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Tabs } from "@/components/tabs";
import { Button, Card, EmptyState, ErrorText } from "@/components/ui";
import { api, audiences, type Customer, type Dashboard } from "@/lib/api";
import { compact, count, money } from "@/lib/format";
import { CustomerFields, readCustomer } from "./customer-fields";

type Row = Customer & { activeKeys: number };

const ranges = [
  { value: 7, label: "7D" },
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
];

const fetchCustomers = () => api<Row[]>("/customers");

export function CustomersPanel() {
  const [customers, setCustomers] = useState<Row[] | null>(null);
  const [days, setDays] = useState(30);
  const [usage, setUsage] = useState<Dashboard | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setCustomers(await fetchCustomers()), []);

  useEffect(() => {
    fetchCustomers()
      .then(setCustomers)
      .catch((cause: Error) => setError(cause.message));
  }, []);

  useEffect(() => {
    let current = true;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    api<Dashboard>(`/dashboard?${new URLSearchParams({ days: String(days), timezone })}`).then(
      (result) => {
        if (current) setUsage(result);
      },
      (cause: Error) => {
        if (current) setError(cause.message);
      },
    );
    return () => {
      current = false;
    };
  }, [days]);

  async function add(form: HTMLFormElement) {
    setBusy(true);
    setError(null);
    try {
      await api("/customers", { method: "POST", body: readCustomer(new FormData(form)) });
      form.reset();
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    }
    setBusy(false);
  }

  const used = new Map(usage?.byCustomer.map((row) => [row.id, row]));
  const cell = "px-2 py-3 text-right whitespace-nowrap";
  // These make way on narrow screens.
  const wide = "hidden @2xl:table-cell";

  return (
    <>
      <Card title="Add customer" description="A project or customer to issue API keys to">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void add(event.currentTarget);
          }}
          className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end"
        >
          <CustomerFields />
          <Button type="submit" variant="primary" disabled={busy} className="justify-center">
            <Plus className="size-4" aria-hidden /> Add
          </Button>
        </form>
        <ErrorText>{error}</ErrorText>
      </Card>
      <Card title="Customers" action={<Tabs label="Usage over" options={ranges} value={days} onChange={setDays} />}>
        {!customers && !error && <p className="text-sm text-muted">Loading customers…</p>}
        {customers?.length === 0 && (
          <EmptyState icon={Users} title="No customers yet" description="Add one above, or while creating an API key." />
        )}
        {customers && customers.length > 0 && (
          <div className={`@container ${usage && usage.days !== days ? "opacity-50" : ""}`}>
            <table className="w-full text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="w-full px-2 py-3 font-medium">Customer</th>
                  <th scope="col" className={`${cell} ${wide} font-medium`}>Active keys</th>
                  <th scope="col" className={`${cell} font-medium`}>Requests</th>
                  <th scope="col" className={`${cell} ${wide} font-medium`}>Tokens</th>
                  <th scope="col" className={`${cell} font-medium`}>Spend</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => {
                  const row = used.get(customer.id);
                  return (
                    <tr key={customer.id} className="border-b border-border last:border-0">
                      <th scope="row" className="w-full max-w-0 px-2 py-3 font-medium">
                        <Link href={`/customers/${customer.id}`} className="line-clamp-2 wrap-anywhere text-accent">
                          {customer.name}
                        </Link>
                        <span className="block text-xs font-normal text-muted">
                          {audiences[customer.audience]}
                          {!customer.enabled && " · Disabled"}
                        </span>
                      </th>
                      <td className={`${cell} ${wide}`}>{customer.activeKeys}</td>
                      <td className={cell}>{usage ? count(row?.requests ?? 0) : "—"}</td>
                      <td className={`${cell} ${wide}`}>
                        {usage ? compact(Number(row?.inputTokens ?? 0) + Number(row?.outputTokens ?? 0)) : "—"}
                      </td>
                      <td className={cell}>{usage ? money(row?.costUsd ?? "0") : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
