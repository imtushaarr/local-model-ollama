"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, ErrorText, PageHeader } from "@/components/ui";
import { api, audiences, type Customer, customerTypes } from "@/lib/api";
import { CustomerFields, readCustomer } from "../customer-fields";
import { CustomerKeys } from "./customer-keys";

const fetchCustomer = (id: string) => api<Customer>(`/customers/${id}`);

export function CustomerDetail({ customerId }: { customerId: string }) {
  const router = useRouter();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = `/customers/${customerId}`;

  const load = useCallback(async () => setCustomer(await fetchCustomer(customerId)), [customerId]);

  useEffect(() => {
    fetchCustomer(customerId)
      .then(setCustomer)
      .catch((cause: Error) => setError(cause.message));
  }, [customerId]);

  const back = (
    <Link href="/customers" className="inline-flex items-center gap-1 text-sm text-accent">
      <ArrowLeft className="size-4" aria-hidden /> Customers
    </Link>
  );

  if (!customer) {
    return (
      <>
        {back}
        {error ? <ErrorText>{error}</ErrorText> : <p className="text-sm text-muted">Loading customer…</p>}
      </>
    );
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError((cause as Error).message);
    }
    setBusy(false);
  }

  const patch = (body: unknown) => async () => {
    await api(path, { method: "PATCH", body });
    await load();
  };

  return (
    <>
      {back}
      <PageHeader
        title={customer.name}
        description={`${customerTypes[customer.type]} · ${audiences[customer.audience]} · ${customer.enabled ? "Enabled" : "Disabled"}`}
        actions={
          <>
            <Button disabled={busy} onClick={() => run(patch({ enabled: !customer.enabled }))}>
              {customer.enabled ? "Disable" : "Enable"}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                if (!window.confirm(`Delete ${customer.name} and all of its API keys?`)) return;
                void run(async () => {
                  await api(path, { method: "DELETE" });
                  router.push("/customers");
                });
              }}
            >
              Delete
            </Button>
          </>
        }
      />
      <ErrorText>{error}</ErrorText>
      <Card title="Details">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const body = readCustomer(new FormData(event.currentTarget));
            void run(async () => {
              await patch(body)();
              setSaved(true);
            });
          }}
          onChange={() => setSaved(false)}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1.5fr_1.2fr_1.5fr_auto] lg:items-end"
        >
          <CustomerFields customer={customer} />
          <Button type="submit" disabled={busy} className="justify-center">
            Save
          </Button>
        </form>
        {saved && (
          <p role="status" className="mt-3 text-sm text-muted">
            Saved.
          </p>
        )}
      </Card>
      <CustomerKeys customerId={customerId} />
    </>
  );
}
