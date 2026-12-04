"use client";

import { useState } from "react";

const ranges = ["7D", "30D", "90D"] as const;

// Selection is visual only until the pages load real data.
export function RangeTabs() {
  const [range, setRange] = useState<(typeof ranges)[number]>("30D");

  return (
    <div role="group" aria-label="Date range" className="flex gap-1">
      {ranges.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={range === value}
          onClick={() => setRange(value)}
          className={`rounded-md px-3 py-1 text-xs font-medium ${
            range === value ? "bg-accent-solid text-on-accent" : "text-muted hover:bg-raised"
          }`}
        >
          {value}
        </button>
      ))}
    </div>
  );
}
