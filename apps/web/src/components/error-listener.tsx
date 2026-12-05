"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

/** Reports errors that no error boundary sees, such as those in event handlers. */
export function ErrorListener() {
  useEffect(() => {
    const error = (event: ErrorEvent) => {
      if (event.error) reportError(event.error);
    };
    const rejection = (event: PromiseRejectionEvent) => reportError(event.reason);
    window.addEventListener("error", error);
    window.addEventListener("unhandledrejection", rejection);
    return () => {
      window.removeEventListener("error", error);
      window.removeEventListener("unhandledrejection", rejection);
    };
  }, []);
  return null;
}
