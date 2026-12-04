"use client";

import { useState } from "react";
import { Tabs } from "@/components/tabs";
import { Card } from "@/components/ui";
import { audiences, type Dashboard } from "@/lib/api";
import { count, money } from "@/lib/format";

const views = {
  byCustomer: { label: "Customer", detail: "For" },
  byKey: { label: "API key", detail: "Owner" },
  byModel: { label: "Model", detail: "Connection" },
};

type View = keyof typeof views;

export function Breakdown({ data }: { data: Dashboard }) {
  const [view, setView] = useState<View>("byCustomer");
  const rows = data[view];
  // Share of spend, or of requests while nothing has a price.
  const byCost = Number(data.totals.costUsd) > 0;
  const whole = byCost ? Number(data.totals.costUsd) : data.totals.requests;
  const columns = [views[view].label, views[view].detail, "Requests", "Failed", "Input tokens", "Output tokens", "Spend", byCost ? "Share of spend" : "Share of requests"];

  return (
    <Card
      title="Breakdown"
      action={
        <Tabs
          label="Group by"
          options={(Object.keys(views) as View[]).map((value) => ({ value, label: views[value].label }))}
          value={view}
          onChange={setView}
        />
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border">
              {columns.map((column, index) => (
                <th key={column} scope="col" className={`px-2 py-3 font-medium whitespace-nowrap ${index > 1 ? "text-right" : ""}`}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border last:border-0">
                <th scope="row" className="px-2 py-3 font-medium">{row.name}</th>
                <td className="px-2 py-3 text-muted">
                  {view === "byCustomer" ? audiences[row.detail as keyof typeof audiences] : row.detail}
                </td>
                {[
                  count(row.requests),
                  count(row.failed),
                  count(row.inputTokens),
                  count(row.outputTokens),
                  money(row.costUsd),
                  `${Math.round(((byCost ? Number(row.costUsd) : row.requests) / whole) * 100)}%`,
                ].map((value, index) => (
                  <td key={index} className="px-2 py-3 text-right">{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
