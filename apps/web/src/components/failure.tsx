"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";
import { reportError } from "@/lib/report-error";

/** What an error boundary shows in place of the page that failed. */
export function Failure({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportError(error, (error as { digest?: string } | null)?.digest);
  }, [error]);

  return (
    <main className="m-auto max-w-md space-y-4 p-8 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-sm text-muted">This page could not be shown. Try again, or reload in a moment.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </main>
  );
}
