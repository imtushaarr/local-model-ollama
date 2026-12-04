"use client";

import { useState, type FormEvent } from "react";
import { Button, ErrorText, inputClass } from "@/components/ui";
import { api, type Budget, budgetPeriods, trimPrice } from "@/lib/api";

export function BudgetForm({
  budget,
  onCancel,
  onSaved,
}: {
  budget?: Budget;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(budget ? `/alerts/budgets/${budget.id}` : "/alerts/budgets", {
        method: budget ? "PATCH" : "POST",
        body: {
          name: fields.get("name"),
          period: fields.get("period"),
          thresholdUsd: String(fields.get("thresholdUsd")).trim(),
        },
      });
      await onSaved();
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium">
        Name
        <input className={`${inputClass} mt-1`} name="name" maxLength={120} defaultValue={budget?.name} required />
      </label>
      <label className="block text-sm font-medium">
        Period
        <select className={`${inputClass} mt-1`} name="period" defaultValue={budget?.period ?? "monthly"}>
          {Object.entries(budgetPeriods).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Amount (US dollars)
        <input
          className={`${inputClass} mt-1`}
          name="thresholdUsd"
          inputMode="decimal"
          pattern="\s*\d{1,10}(\.\d{1,8})?\s*"
          title="An amount such as 25 or 2.50"
          defaultValue={budget && trimPrice(budget.thresholdUsd)}
          required
        />
      </label>
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {budget ? "Save" : "Create budget"}
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
