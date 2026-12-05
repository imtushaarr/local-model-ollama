"use client";

import { ArrowRight, Box, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { Dashboard, UsageGroup } from "@/lib/api";
import { compact, count, money } from "@/lib/format";
import { BreakdownDialog, type View } from "./breakdown-dialog";

const SHOWN = 5;
const colors = ["bg-series-1", "bg-series-2", "bg-series-3", "bg-series-4", "bg-series-5"];

/** A color stays with its row while ranks change under it. */
function useColors(rows: UsageGroup[]) {
  const [slots, setSlots] = useState(() => new Map<string, number>());
  const added = rows.filter((row) => !slots.has(row.id));
  if (added.length) {
    const next = new Map(slots);
    for (const row of added) next.set(row.id, next.size);
    setSlots(next);
  }
  return (id: string) => colors[(slots.get(id) ?? 0) % colors.length];
}

export function Breakdown({ data, period }: { data: Dashboard; period: string }) {
  const [all, setAll] = useState<View | null>(null);
  return (
    <>
      <div className="grid gap-6 xl:grid-cols-2">
        <Summary title="Breakdown by model" label="Model" icon={Box} rows={data.byModel} data={data} bars onViewAll={() => setAll("byModel")} />
        <Summary title="Customer breakdown" label="Customer" icon={Users} rows={data.byCustomer} data={data} onViewAll={() => setAll("byCustomer")} />
      </div>
      {all && <BreakdownDialog data={data} period={period} initial={all} onClose={() => setAll(null)} />}
    </>
  );
}

function Summary({
  title,
  label,
  icon: Icon,
  rows,
  data,
  bars = false,
  onViewAll,
}: {
  title: string;
  label: string;
  icon: LucideIcon;
  rows: UsageGroup[];
  data: Dashboard;
  bars?: boolean;
  onViewAll: () => void;
}) {
  const shown = rows.slice(0, SHOWN);
  const color = useColors(shown);
  // Share of spend, or of requests while nothing has a price.
  const byCost = Number(data.totals.costUsd) > 0;
  const share = (row: UsageGroup) =>
    byCost ? Number(row.costUsd) / Number(data.totals.costUsd) : row.requests / data.totals.requests;
  const barLabel = byCost ? "Share of spend" : "Share of requests";
  const number = "px-1.5 py-3 text-right whitespace-nowrap @sm:px-2";
  // Tokens give way to the name on phones; "View all" still has them.
  const tokens = "hidden @sm:table-cell";

  return (
    <section className="@container min-w-0 rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Icon className="size-5 text-accent" aria-hidden /> {title}
        </h2>
        <button type="button" onClick={onViewAll} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium whitespace-nowrap text-accent">
          View all <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
      <div>
        <table className="w-full text-left text-sm tabular-nums">
          <thead className="text-muted">
            <tr className="border-b border-border">
              <th scope="col" className="w-full px-1.5 py-2 font-medium @sm:px-2">{label}</th>
              {bars && (
                <th scope="col" className="hidden px-2 py-2 @md:table-cell">
                  <span className="sr-only">{barLabel}</span>
                </th>
              )}
              {["Requests", "Tokens", "Spend"].map((column) => (
                <th key={column} scope="col" className={`px-1.5 py-2 text-right font-medium @sm:px-2 ${column === "Tokens" ? tokens : ""}`}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => {
              const percent = `${Math.round(share(row) * 100)}%`;
              // The same model under two connections needs telling apart.
              const twin = bars && rows.some((other) => other.id !== row.id && other.name === row.name);
              const bar = (
                <div className="h-2 rounded-full bg-raised" aria-hidden>
                  <div className={`h-full rounded-full ${color(row.id)}`} style={{ width: `${share(row) * 100}%` }} />
                </div>
              );
              return (
                <tr key={row.id} className="border-b border-border last:border-0">
                  {/* max-w-0 with w-full: the name takes what the figures leave, and no more. */}
                  <th scope="row" className="w-full max-w-0 px-1.5 py-3 font-medium @sm:px-2" title={row.name}>
                    <span className="flex items-center gap-2 @sm:gap-3">
                      <span className={`size-3 shrink-0 rounded-full ${color(row.id)}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 wrap-anywhere">{row.name}</span>
                        {twin && <span className="block truncate text-xs font-normal text-muted">{row.detail}</span>}
                        {/* Under the name where there is no room beside it. */}
                        {bars && <span className="mt-1.5 block @md:hidden">{bar}</span>}
                      </span>
                    </span>
                  </th>
                  {bars && (
                    <td className="hidden px-2 py-3 @md:table-cell" title={`${barLabel}: ${percent}`}>
                      <div className="w-20 @lg:w-36">{bar}</div>
                      <span className="sr-only">{percent}</span>
                    </td>
                  )}
                  <td className={number}>{count(row.requests)}</td>
                  <td className={`${number} ${tokens}`} title={`${count(row.inputTokens)} input · ${count(row.outputTokens)} output`}>
                    {compact(Number(row.inputTokens) + Number(row.outputTokens))}
                  </td>
                  <td className={number}>{money(row.costUsd)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN && (
        <p className="px-2 pt-2 text-xs text-muted">
          Top {SHOWN} of {rows.length}
        </p>
      )}
    </section>
  );
}
