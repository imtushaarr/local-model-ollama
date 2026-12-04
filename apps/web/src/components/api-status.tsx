"use client";

import { useEffect, useState } from "react";

type Status = "checking" | "online" | "offline";

const styles: Record<Status, { label: string; dot: string }> = {
  checking: { label: "Checking API", dot: "bg-muted" },
  online: { label: "API & database online", dot: "bg-emerald-500" },
  offline: { label: "API or database offline", dot: "bg-red-500" },
};

export function ApiStatus() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    let cancelled = false;
    const check = () =>
      fetch("/api/health", { cache: "no-store" })
        .then((res) => res.ok)
        .catch(() => false)
        .then((ok) => {
          if (!cancelled) setStatus(ok ? "online" : "offline");
        });

    check();
    const timer = setInterval(check, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const { label, dot } = styles[status];
  return (
    <span role="status" className="flex items-center gap-2 text-xs text-muted">
      <span className={`size-2 rounded-full ${dot}`} aria-hidden />
      {label}
    </span>
  );
}
