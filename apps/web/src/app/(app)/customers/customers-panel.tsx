"use client";

import { KeyRound, Plus, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, EmptyState, ErrorText, StatCard } from "@/components/ui";
import { api, audiences, type Customer, customerTypes } from "@/lib/api";
import { CustomerFields, readCustomer } from "./customer-fields";

type Row = Customer & { activeKeys: number };

const fetchCustomers = () => api<Row[]>("/customers");

export function CustomersPanel() {
  const [customers, setCustomers] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setCustomers(await fetchCustomers()), []);

  useEffect(() => {
    fetchCustomers()
      .then(setCustomers)
      .catch((cause: Error) => setError(cause.message));
  }, []);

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

  const activeKeys = customers?.reduce((sum, customer) => sum + customer.activeKeys, 0);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Total Customers" value={String(customers?.length ?? "—")} icon={Users} />
        <StatCard label="Active API Keys" value={String(activeKeys ?? "—")} icon={KeyRound} />
      </div>
      <Card title="Add customer" description="An application, project or external API consumer you serve">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void add(event.currentTarget);
          }}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1.5fr_1.2fr_1.5fr_auto] lg:items-end"
        >
          <CustomerFields />
          <Button type="submit" variant="primary" disabled={busy} className="justify-center">
            <Plus className="size-4" aria-hidden /> Add
          </Button>
        </form>
        <ErrorText>{error}</ErrorText>
      </Card>
      <Card title="Customers" description="Everyone API keys have been made for">
        {!customers && !error && <p className="text-sm text-muted">Loading customers…</p>}
        {customers?.length === 0 && (
          <EmptyState icon={Users} title="No customers yet" description="Add one above, or while creating an API key." />
        )}
        {customers && customers.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  {["Customer", "Type", "For", "External ID", "Active keys", "Status", ""].map((column) => (
                    <th key={column} scope="col" className="px-2 py-3 font-medium whitespace-nowrap">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id} className="border-b border-border last:border-0">
                    <td className="px-2 py-3 font-medium">{customer.name}</td>
                    <td className="px-2 py-3 whitespace-nowrap">{customerTypes[customer.type]}</td>
                    <td className="px-2 py-3 whitespace-nowrap">{audiences[customer.audience]}</td>
                    <td className="px-2 py-3 text-muted">{customer.externalId ?? "—"}</td>
                    <td className="px-2 py-3">{customer.activeKeys}</td>
                    <td className="px-2 py-3">{customer.enabled ? "Enabled" : "Disabled"}</td>
                    <td className="px-2 py-3 text-right whitespace-nowrap">
                      <Link
                        href={`/customers/${customer.id}`}
                        aria-label={`Open ${customer.name}`}
                        className="text-accent"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
