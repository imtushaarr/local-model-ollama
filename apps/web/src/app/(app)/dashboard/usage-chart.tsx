"use client";

import { useState } from "react";
import { Tabs } from "@/components/tabs";
import { Card } from "@/components/ui";
import type { Dashboard } from "@/lib/api";
import { compact, count, money, shortDay } from "@/lib/format";

type Day = Dashboard["daily"][number];

const blue = { color: "bg-series-1", line: "text-series-1" };
const orange = { color: "bg-series-2", line: "text-series-2" };

const metrics = {
  requests: {
    label: "Requests",
    format: count,
    axis: compact,
    // Counts have no halves, so the middle gridline needs an even top.
    step: 2,
    series: [{ name: "Requests", ...blue, read: (day: Day) => day.requests }],
  },
  tokens: {
    label: "Tokens",
    format: count,
    axis: compact,
    step: 2,
    series: [
      { name: "Input", ...blue, read: (day: Day) => Number(day.inputTokens) },
      { name: "Output", ...orange, read: (day: Day) => Number(day.outputTokens) },
    ],
  },
  cost: {
    label: "Spend",
    format: money,
    axis: money,
    step: 0,
    series: [{ name: "Spend", ...blue, read: (day: Day) => Number(day.costUsd) }],
  },
};

type Metric = keyof typeof metrics;

/** The next round number at or above the highest point. */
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
  // Lines are not stacked, so the scale only has to hold the highest single value.
  const top = ceiling(Math.max(...daily.flatMap((day) => series.map((entry) => entry.read(day)))), step);
  const last = daily.length - 1;
  // A single day sits in the middle.
  const across = (index: number) => (last ? (index / last) * 100 : 50);
  // First, middle and last, without repeating any when there are only a few.
  const labelled = [...new Set([0, Math.floor(last / 2), last])];
  const down = (value: number) => 100 - (value / top) * 100;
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
              <span className={`h-0.5 w-4 ${entry.color}`} aria-hidden />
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
          <div className="min-w-0 flex-1 px-1.5">
            <div
              className="relative h-56 touch-pan-y outline-offset-4"
              tabIndex={0}
              role="group"
              aria-label={`Daily ${metrics[metric].label.toLowerCase()}. Use the left and right arrow keys to read each day.`}
              onPointerMove={(event) => {
                const box = event.currentTarget.getBoundingClientRect();
                const index = Math.round(((event.clientX - box.left) / box.width) * last);
                setActive(Math.min(Math.max(index, 0), last));
              }}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive((current) => current ?? last)}
              onBlur={() => setActive(null)}
              onKeyDown={(event) => {
                const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
                if (!move) return;
                event.preventDefault();
                setActive((current) => Math.min(Math.max((current ?? last) + move, 0), last));
              }}
            >
              {["top-0", "top-1/2", "bottom-0"].map((place) => (
                <div key={place} className={`absolute inset-x-0 h-px bg-border ${place}`} aria-hidden />
              ))}
              {active !== null && (
                <div className="absolute inset-y-0 w-px bg-muted" style={{ left: `${across(active)}%` }} aria-hidden />
              )}
              {/* Stretched to fit, so the strokes are told not to stretch with it. */}
              <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                {series.map((entry) => {
                  const points = daily.map((day, index) => `${across(index)},${down(entry.read(day))}`).join(" ");
                  return (
                    <g key={entry.name} className={entry.line}>
                      {series.length === 1 && last > 0 && <polygon points={`0,100 ${points} 100,100`} fill="currentColor" opacity={0.1} />}
                      <polyline
                        points={points}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    </g>
                  );
                })}
              </svg>
              {/* Dots on days with usage, while there is room for them, and on the day being read. */}
              {series.map((entry) =>
                daily.map((day, index) => {
                  const marked = index === active || index === last || (daily.length <= 31 && entry.read(day) > 0);
                  if (!marked) return null;
                  return (
                    <span
                      key={`${entry.name}:${day.date}`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface ${entry.color} ${index === active ? "size-2.5" : "size-2"}`}
                      style={{ left: `${across(index)}%`, top: `${down(entry.read(day))}%` }}
                      aria-hidden
                    />
                  );
                }),
              )}
              <p className="sr-only" aria-live="polite">
                {shown ? `${shortDay(shown.date)}: ${series.map((entry) => `${entry.name} ${format(entry.read(shown))}`).join(", ")}` : ""}
              </p>
              {shown && active !== null && (
                <div
                  className="pointer-events-none absolute top-2 z-10 rounded-lg border border-border bg-surface px-3 py-2 text-xs whitespace-nowrap shadow-lg"
                  style={
                    active < daily.length / 2
                      ? { left: `calc(${across(active)}% + 0.75rem)` }
                      : { right: `calc(${100 - across(active)}% + 0.75rem)` }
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
            <div className={`mt-2 flex text-xs text-muted ${last ? "justify-between" : "justify-center"}`}>
              {labelled.map((index) => (
                <span key={index}>{shortDay(daily[index].date)}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
