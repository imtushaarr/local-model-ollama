"use client";

import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui";

export type ExportFormat = "csv" | "pdf";

const options = [
  { format: "csv", label: "CSV file", hint: "For spreadsheets", icon: FileSpreadsheet },
  { format: "pdf", label: "PDF file", hint: "A report to save or print", icon: FileText },
] as const;

export function ExportMenu({ onChoose }: { onChoose: (format: ExportFormat) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const trigger = () => root.current?.querySelector("button");

  useEffect(() => {
    if (!open) return;
    const leave = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger()?.focus();
    };
    document.addEventListener("pointerdown", leave);
    document.addEventListener("focusin", leave);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", leave);
      document.removeEventListener("focusin", leave);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <Button aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Download className="size-4" aria-hidden /> Export file
        <ChevronDown className={`size-4 ${open ? "rotate-180" : ""}`} aria-hidden />
      </Button>
      <ul
        id={id}
        hidden={!open}
        className="absolute top-full left-0 z-20 mt-2 w-60 rounded-lg border border-border bg-surface p-1 shadow-lg sm:right-0 sm:left-auto"
      >
        {options.map(({ format, label, hint, icon: Icon }) => (
          <li key={format}>
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-raised"
              onClick={() => {
                setOpen(false);
                // So that closing the dialog returns focus here.
                trigger()?.focus();
                onChoose(format);
              }}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span>
                <span className="block font-medium">{label}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
