"use client";

import { Printer } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ErrorText } from "@/components/ui";
import { api, type Report } from "@/lib/api";
import { longDay } from "@/lib/format";
import { ReportDocument } from "./report-document";

/** What the browser offers as the file name when saving as PDF. */
const fileName = (report: Report) =>
  ["exorai-report", report.customer, report.from, "to", report.to]
    .filter(Boolean)
    .join("-")
    .replace(/[^\p{L}\p{N}]+/gu, "-");

export function ReportView() {
  const query = useSearchParams().toString();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Report>(`/dashboard/report?${query}`).then(setReport, (cause: Error) => setError(cause.message));
  }, [query]);

  useEffect(() => {
    if (report) document.title = fileName(report);
  }, [report]);

  return (
    <main className="report mx-auto w-full max-w-4xl p-6 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/dashboard" className="text-sm font-medium text-accent">
          Back to dashboard
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted">Choose “Save as PDF” as the printer.</span>
          <Button variant="primary" disabled={!report} onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden /> Print or save as PDF
          </Button>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      {!report && !error && <p className="text-sm text-muted">Preparing the report…</p>}
      {report && (
        <ReportDocument report={report} period={`${longDay(report.from)} to ${longDay(report.to)}`} />
      )}
    </main>
  );
}
