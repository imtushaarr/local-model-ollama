"use client";

import { Calendar } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Modal } from "@/components/modal";
import { Button, inputClass } from "@/components/ui";
import { longDay, shortDay } from "@/lib/format";

/** What was asked for: the last so many days, or two dates. */
export type Range = { days: number } | { from: string; to: string };

const presets = [7, 30, 90];
const MAX_DAYS = 366;

/** A date as a date input wants it, in the browser's own time zone. */
const day = (date: Date) => date.toLocaleDateString("en-CA");
const daysBefore = (date: string, days: number) =>
  new Date(Date.parse(date) - days * 86_400_000).toISOString().slice(0, 10);

export const rangeKey = (range: Range) => ("days" in range ? `${range.days}` : `${range.from}:${range.to}`);

/** Dates with their years only where they would otherwise be unclear. */
function dates({ from, to }: { from: string; to: string }) {
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${longDay(from)} – ${longDay(to)}`;
  return from === to ? shortDay(from) : `${shortDay(from)} – ${shortDay(to)}`;
}

/** The range the figures cover, to put in a sentence. */
export const describe = (range: Range) => ("days" in range ? `the last ${range.days} days` : dates(range));

export function RangePicker({ value, onChange }: { value: Range; onChange: (range: Range) => void }) {
  const [choosing, setChoosing] = useState(false);
  const look = (selected: boolean) =>
    `inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
      selected ? "bg-accent-solid text-on-accent" : "hover:bg-raised"
    }`;

  return (
    <>
      <div role="group" aria-label="Date range" className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-border bg-surface p-1">
        {presets.map((days) => {
          const selected = "days" in value && value.days === days;
          return (
            <button key={days} type="button" aria-pressed={selected} className={look(selected)} onClick={() => onChange({ days })}>
              {days}D
            </button>
          );
        })}
        <button type="button" aria-pressed={"from" in value} className={look("from" in value)} onClick={() => setChoosing(true)}>
          {"from" in value ? dates(value) : "Custom"}
          <Calendar className="size-4" aria-hidden />
        </button>
      </div>
      {choosing && (
        <CustomRange
          value={value}
          onClose={() => setChoosing(false)}
          onApply={(range) => {
            onChange(range);
            setChoosing(false);
          }}
        />
      )}
    </>
  );
}

function CustomRange({
  value,
  onClose,
  onApply,
}: {
  value: Range;
  onClose: () => void;
  onApply: (range: Range) => void;
}) {
  const today = day(new Date());
  // Starts from what is on screen.
  const [range, setRange] = useState(() =>
    "from" in value ? value : { from: daysBefore(today, value.days - 1), to: today },
  );
  const now = new Date();
  const shortcuts = {
    Today: { from: today, to: today },
    "This month": { from: day(new Date(now.getFullYear(), now.getMonth(), 1)), to: today },
    // Day 0 of a month is the last day of the one before.
    "Last month": {
      from: day(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: day(new Date(now.getFullYear(), now.getMonth(), 0)),
    },
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    onApply(range);
  }

  const date = (name: "from" | "to", label: string, min?: string, max?: string) => (
    <label className="block text-sm font-medium">
      {label}
      <input
        type="date"
        className={`${inputClass} mt-1`}
        value={range[name]}
        min={min}
        max={max}
        onChange={(event) => setRange({ ...range, [name]: event.target.value })}
        required
      />
    </label>
  );

  // The browser holds each date within these, so the API's limits are not hit by hand.
  const earliest = range.to && daysBefore(range.to, MAX_DAYS - 1);

  return (
    <Modal title="Custom range" description={`Any ${MAX_DAYS} days or fewer`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {Object.entries(shortcuts).map(([label, dates]) => (
            <Button key={label} onClick={() => setRange(dates)}>{label}</Button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {date("from", "From", earliest, range.to || today)}
          {date("to", "To (included)", range.from, today)}
        </div>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">Apply</Button>
        </div>
      </form>
    </Modal>
  );
}
