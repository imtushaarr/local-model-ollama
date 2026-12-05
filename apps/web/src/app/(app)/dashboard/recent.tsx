"use client";

import { ArrowRight, CircleCheck, CircleSlash, CircleX, Clock } from "lucide-react";
import { useState } from "react";
import { Modal } from "@/components/modal";
import { Card } from "@/components/ui";
import type { RecentRequest } from "@/lib/api";
import { count, duration, money } from "@/lib/format";

const SHOWN = 5;

const statuses = {
  success: { label: "Success", icon: CircleCheck, color: "text-green-600" },
  error: { label: "Error", icon: CircleX, color: "text-red-500" },
  timeout: { label: "Timed out", icon: Clock, color: "text-amber-500" },
  cancelled: { label: "Cancelled", icon: CircleSlash, color: "text-muted" },
};

const when = (value: string) =>
  new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

const columns = ["Time", "Status", "Model", "API key", "Response time", "Tokens in / out", "Cost"];

export function Recent({ requests }: { requests: RecentRequest[] }) {
  const [all, setAll] = useState(false);

  return (
    <Card
      title="Recent requests"
      description="Prompts and replies are never stored."
      action={
        requests.length > SHOWN && (
          <button type="button" onClick={() => setAll(true)} className="inline-flex items-center gap-1 text-sm font-medium text-accent">
            View all <ArrowRight className="size-4" aria-hidden />
          </button>
        )
      }
    >
      <Requests requests={requests.slice(0, SHOWN)} />
      {all && (
        <Modal
          title="Recent requests"
          description={`The latest ${requests.length} in this range. Requests refused by a key's limits are not listed.`}
          onClose={() => setAll(false)}
          wide
        >
          <Requests requests={requests} />
        </Modal>
      )}
    </Card>
  );
}

/** A table where there is room for its columns, and two lines a request where not. */
function Requests({ requests }: { requests: RecentRequest[] }) {
  return (
    <div className="@container">
      <ul className="divide-y divide-border text-sm tabular-nums @3xl:hidden">
        {requests.map((entry) => {
          const { label, icon: Icon, color } = statuses[entry.status];
          return (
            <li key={entry.id} className="flex gap-3 py-3">
              <Icon className={`mt-0.5 size-4 shrink-0 ${color}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="flex justify-between gap-3 font-medium">
                  <span className="truncate">{entry.model}</span>
                  <span>{money(entry.costUsd)}</span>
                </p>
                <p className="truncate text-xs text-muted">
                  {[entry.apiKey, entry.customer].filter(Boolean).join(" · ") || "—"}
                </p>
                <p className="text-xs text-muted">
                  <span className="sr-only">{label}, </span>
                  {when(entry.occurredAt)} · {duration(entry.latencyMs)} · {count(entry.inputTokens)} in /{" "}
                  {count(entry.outputTokens)} out
                </p>
                {entry.errorMessage && (
                  <p className="mt-1 text-xs break-words text-muted">
                    {label}: {entry.errorMessage}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto @3xl:block">
        <table className="w-full text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border">
              {columns.map((column, index) => (
                <th key={column} scope="col" className={`px-2 py-2 font-medium whitespace-nowrap ${index > 3 ? "text-right" : ""}`}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {requests.map((entry) => {
              const { label, icon: Icon, color } = statuses[entry.status];
              return (
                <tr key={entry.id} className="border-b border-border align-top last:border-0">
                  <td className="px-2 py-2 whitespace-nowrap">{when(entry.occurredAt)}</td>
                  <td className="px-2 py-2">
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <Icon className={`size-4 ${color}`} aria-hidden />
                      {label}
                    </span>
                    {entry.errorMessage && (
                      <p className="mt-1 max-w-56 text-xs break-words text-muted">{entry.errorMessage}</p>
                    )}
                  </td>
                  <td className="px-2 py-2 break-words">
                    {entry.model}
                    <p className="text-xs text-muted">{entry.provider}</p>
                  </td>
                  <td className="px-2 py-2 break-words">
                    {entry.apiKey ?? "—"}
                    <p className="text-xs text-muted">{entry.customer}</p>
                  </td>
                  <td className="px-2 py-2 text-right whitespace-nowrap">{duration(entry.latencyMs)}</td>
                  <td className="px-2 py-2 text-right whitespace-nowrap">
                    {count(entry.inputTokens)} / {count(entry.outputTokens)}
                  </td>
                  <td className="px-2 py-2 text-right">{money(entry.costUsd)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
