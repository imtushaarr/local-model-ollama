"use client";

import { Failure } from "@/components/failure";
import "./globals.css";

/** For a failure in the root layout, which this replaces. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen">
        <Failure {...props} />
      </body>
    </html>
  );
}
