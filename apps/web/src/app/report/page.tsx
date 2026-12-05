import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportView } from "./report-view";

export const metadata: Metadata = { title: "Usage report" };

export default function ReportPage() {
  return (
    // The report is chosen by the address, unknown while prerendering.
    <Suspense>
      <ReportView />
    </Suspense>
  );
}
