"use client";

import { CircleCheck, Plus, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ALERTS_CHANGED } from "@/components/alert-bell";
import { Modal } from "@/components/modal";
import { Button, Card, EmptyState, ErrorText, PageHeader } from "@/components/ui";
import { api, type Alerts, type Budget, fetchAlerts } from "@/lib/api";
import { BudgetForm } from "./budget-form";
import { BudgetRow } from "./budget-row";
import { WarningRow } from "./warning-row";

export function AlertsPanel() {
  const [data, setData] = useState<Alerts | null>(null);
  const [editing, setEditing] = useState<Budget | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setData(await fetchAlerts());
    window.dispatchEvent(new Event(ALERTS_CHANGED));
  }, []);

  useEffect(() => {
    fetchAlerts().then(setData, (cause: Error) => setError(cause.message));
    const timer = setInterval(() => {
      if (!document.hidden) fetchAlerts().then(setData, () => {});
    }, 10_000);
    return () => clearInterval(timer);
  }, []);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError((cause as Error).message);
    }
    await load().catch(() => {});
    setBusy(false);
  }

  const create = (
    <Button variant="primary" disabled={!data || busy} onClick={() => setEditing("new")}>
      <Plus className="size-4" aria-hidden /> Create budget
    </Button>
  );

  return (
    <>
      <PageHeader title="Alerts" description="What needs your attention, and the spending you want to watch" actions={create} />
      <ErrorText>{error}</ErrorText>
      {!data && !error && <p className="text-sm text-muted">Loading alerts…</p>}
      {data && (
        <>
          <Card
            title="Needs attention"
            description="Keys are watched automatically: credit 80% used, expiry within 7 days, and repeated failures in the last 24 hours. A warning clears once its cause does."
          >
            {data.warnings.length === 0 ? (
              <EmptyState icon={CircleCheck} title="Nothing needs attention" description="Your keys and budgets are within their limits." />
            ) : (
              <ul className="divide-y divide-border">
                {data.warnings.map((warning) => (
                  <WarningRow key={warning.id} warning={warning} />
                ))}
              </ul>
            )}
          </Card>
          <Card
            title="Spending budgets"
            description="Warns at 80% of an amount across all your keys, per day, week (from Monday) or month. It does not stop requests: use a key's credit limit for that."
          >
            {data.budgets.length === 0 ? (
              <EmptyState icon={Wallet} title="No budgets" description="Create one to be warned when spending nears an amount." action={create} />
            ) : (
              <ul className="divide-y divide-border">
                {data.budgets.map((budget) => (
                  <BudgetRow
                    key={budget.id}
                    budget={budget}
                    busy={busy}
                    onEdit={() => setEditing(budget)}
                    onToggle={() =>
                      void run(() => api(`/alerts/budgets/${budget.id}`, { method: "PATCH", body: { enabled: !budget.enabled } }))
                    }
                    onRemove={() => {
                      if (!window.confirm(`Remove the budget ${budget.name}?`)) return;
                      void run(() => api(`/alerts/budgets/${budget.id}`, { method: "DELETE" }));
                    }}
                  />
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      {editing && (
        <Modal title={editing === "new" ? "Create budget" : `Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <BudgetForm
            budget={editing === "new" ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await load().catch((cause: Error) => setError(cause.message));
            }}
          />
        </Modal>
      )}
    </>
  );
}
