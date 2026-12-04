import { CircleAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { budgetPeriods, type Warning } from "@/lib/api";
import { money } from "@/lib/format";

const when = (value: string) =>
  new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function describe(warning: Warning) {
  switch (warning.kind) {
    case "credit":
      return {
        title: warning.severity === "critical" ? "is out of credit" : "is running low on credit",
        detail: `${money(warning.spentUsd)} of ${money(warning.limitUsd)} used · ${warning.owner}`,
      };
    case "expiry":
      return {
        title: warning.expired ? "has expired" : "expires soon",
        detail: `${when(warning.expiresAt)} · ${warning.owner}`,
      };
    case "failures":
      return {
        title: "has failing requests",
        detail: `${warning.failed} of ${warning.requests} failed in the last 24 hours · ${warning.owner}${warning.lastError ? ` · Latest: ${warning.lastError}` : ""}`,
      };
    case "budget":
      return {
        title: warning.severity === "critical" ? "budget is exceeded" : "budget is nearly spent",
        detail: `${money(warning.spentUsd)} of ${money(warning.limitUsd)} · ${budgetPeriods[warning.period]}`,
      };
  }
}

export function WarningRow({ warning }: { warning: Warning }) {
  const { title, detail } = describe(warning);
  const critical = warning.severity === "critical";
  const Icon = critical ? CircleAlert : TriangleAlert;

  return (
    <li className="flex flex-wrap items-start gap-3 py-3">
      <Icon className={`mt-0.5 size-5 shrink-0 ${critical ? "text-red-500" : "text-amber-500"}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          <span className="sr-only">{critical ? "Critical: " : "Warning: "}</span>
          {warning.name} {title}
        </p>
        <p className="text-sm break-words text-muted">{detail}</p>
      </div>
      {warning.kind !== "budget" && (
        <Link href={warning.kind === "failures" ? "/dashboard" : "/api-keys"} className="text-sm font-medium text-accent">
          {warning.kind === "failures" ? "See requests" : "Open API Keys"}
        </Link>
      )}
    </li>
  );
}
