import { Button } from "@/components/ui";
import { type Budget, budgetPeriods } from "@/lib/api";
import { money } from "@/lib/format";

const looks = {
  ok: { label: "Within budget", fill: "bg-series-1" },
  near: { label: "Nearly spent", fill: "bg-amber-500" },
  exceeded: { label: "Exceeded", fill: "bg-red-500" },
};

export function BudgetRow({
  budget,
  busy,
  onEdit,
  onToggle,
  onRemove,
}: {
  budget: Budget;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const used = Number(budget.spentUsd) / Number(budget.thresholdUsd);
  const { label, fill } = looks[budget.status];

  return (
    <li className="space-y-2 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{budget.name}</p>
          <p className="text-sm text-muted">
            {budgetPeriods[budget.period]} · {money(budget.spentUsd)} of {money(budget.thresholdUsd)} ·{" "}
            {budget.enabled ? label : "Paused"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button disabled={busy} onClick={onEdit}>Edit</Button>
          <Button disabled={busy} onClick={onToggle}>{budget.enabled ? "Pause" : "Resume"}</Button>
          <Button disabled={busy} onClick={onRemove}>Remove</Button>
        </div>
      </div>
      <div
        role="meter"
        aria-label={`${budget.name}: share of budget spent`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(Math.round(used * 100), 100)}
        className="h-2 overflow-hidden rounded-full bg-raised"
      >
        <div className={`h-full rounded-full ${budget.enabled ? fill : "bg-muted"}`} style={{ width: `${Math.min(used, 1) * 100}%` }} />
      </div>
    </li>
  );
}
