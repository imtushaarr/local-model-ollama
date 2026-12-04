"use client";

import { useState } from "react";
import { Tabs } from "@/components/tabs";
import { Card } from "@/components/ui";
import type { Dashboard } from "@/lib/api";
import { compact, count, money, shortDay } from "@/lib/format";

type Day = Dashboard["daily"][number];

const metrics = {
  requests: {
    label: "Requests",
    format: count,
    axis: compact,
    // Counts have no halves, so the middle gridline needs an even top.
    step: 2,
    series: [{ name: "Requests", color: "bg-series-1", read: (day: Day) => day.requests }],
  },
  tokens: {
    label: "Tokens",
    format: count,
    axis: compact,
    step: 2,
    series: [
      { name: "Input", color: "bg-series-1", read: (day: Day) => Number(day.inputTokens) },
      { name: "Output", color: "bg-series-2", read: (day: Day) => Number(day.outputTokens) },
    ],
  },
  cost: {
    label: "Spend",
    format: money,
    axis: money,
    step: 0,
    series: [{ name: "Spend", color: "bg-series-1", read: (day: Day) => Number(day.costUsd) }],
  },
};

type Metric = keyof typeof metrics;

/** The next round number at or above the tallest column. */
function ceiling(value: number, step: number) {
  if (value <= 0) return step || 1;
  const unit = 10 ** Math.floor(Math.log10(value));
  const top = [1, 2, 4, 5, 10].map((factor) => factor * unit).find((candidate) => candidate >= value)!;
  return Math.max(top, step);
}

export function UsageChart({ daily }: { daily: Day[] }) {
  const [metric, setMetric] = useState<Metric>("requests");
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const { format, axis, step, series } = metrics[metric];
  const totals = daily.map((day) => series.reduce((sum, entry) => sum + entry.read(day), 0));
  const top = ceiling(Math.max(...totals), step);
  const shown = active === null ? undefined : daily[active];

  return (
    <Card
      title="Daily usage"
      action={
        <div className="flex flex-wrap items-center gap-3">
          <Tabs
            label="Measure"
            options={(Object.keys(metrics) as Metric[]).map((value) => ({ value, label: metrics[value].label }))}
            value={metric}
            onChange={setMetric}
          />
          <button type="button" className="text-xs font-medium text-accent" onClick={() => setAsTable(!asTable)}>
            {asTable ? "Show chart" : "Show table"}
          </button>
        </div>
      }
    >
      {series.length > 1 && (
        <ul className="mb-3 flex gap-4 text-xs text-muted">
          {series.map((entry) => (
            <li key={entry.name} className="flex items-center gap-1.5">
              <span className={`size-2.5 rounded-sm ${entry.color}`} aria-hidden />
              {entry.name}
            </li>
          ))}
        </ul>
      )}
      {asTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="px-2 py-2 font-medium">Date</th>
                {series.map((entry) => (
                  <th key={entry.name} scope="col" className="px-2 py-2 text-right font-medium">
                    {entry.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...daily].reverse().map((day) => (
                <tr key={day.date} className="border-b border-border">
                  <th scope="row" className="px-2 py-1.5 font-normal">{shortDay(day.date)}</th>
                  {series.map((entry) => (
                    <td key={entry.name} className="px-2 py-1.5 text-right">
                      {format(entry.read(day))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-2">
          <div className="flex h-56 w-12 shrink-0 flex-col justify-between text-right text-xs text-muted tabular-nums">
            {[top, top / 2, 0].map((tick, index) => (
              <span key={index} className="h-0 -translate-y-2">{axis(tick)}</span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-56" onPointerLeave={() => setActive(null)}>
              {["top-0", "top-1/2", "bottom-0"].map((place) => (
                <div key={place} className={`absolute inset-x-0 h-px bg-border ${place}`} aria-hidden />
              ))}
              <div className="relative flex h-full">
                {daily.map((day, index) => {
                  const parts = series.filter((entry) => entry.read(day) > 0);
                  return (
                    <div
                      key={day.date}
                      tabIndex={0}
                      role="img"
                      aria-label={`${shortDay(day.date)}: ${series.map((entry) => `${entry.name} ${format(entry.read(day))}`).join(", ")}`}
                      onPointerEnter={() => setActive(index)}
                      onFocus={() => setActive(index)}
                      onBlur={() => setActive(null)}
                      className={`flex h-full min-w-0 flex-1 flex-col-reverse items-center gap-0.5 px-px ${active === index ? "bg-raised" : ""}`}
                    >
                      {parts.map((entry, position) => (
                        <div
                          key={entry.name}
                          className={`w-full max-w-6 shrink-0 ${entry.color} ${position === parts.length - 1 ? "rounded-t" : ""}`}
                          // Any usage at all stays visible next to a very busy day.
                          style={{ height: `max(2px, calc(${(entry.read(day) / top) * 100}% - ${position ? 2 : 0}px))` }}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
              {shown && active !== null && (
                <div
                  className="pointer-events-none absolute top-2 z-10 rounded-lg border border-border bg-surface px-3 py-2 text-xs whitespace-nowrap shadow-lg"
                  style={
                    active < daily.length / 2
                      ? { left: `${((active + 1) / daily.length) * 100}%` }
                      : { right: `${((daily.length - active) / daily.length) * 100}%` }
                  }
                >
                  <p className="text-muted">{shortDay(shown.date)}</p>
                  {series.map((entry) => (
                    <p key={entry.name} className="mt-1 flex items-center gap-1.5">
                      <span className={`h-0.5 w-3 ${entry.color}`} aria-hidden />
                      <strong>{format(entry.read(shown))}</strong>
                      <span className="text-muted">{entry.name}</span>
                    </p>
                  ))}
                  {metric === "requests" && shown.failed > 0 && (
                    <p className="mt-1 text-muted">{count(shown.failed)} of them failed</p>
                  )}
                </div>
              )}
            </div>
            <div className="mt-2 flex justify-between text-xs text-muted">
              {[0, Math.floor((daily.length - 1) / 2), daily.length - 1].map((index) => (
                <span key={index}>{shortDay(daily[index].date)}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
