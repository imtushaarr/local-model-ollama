"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchAlerts } from "@/lib/api";

/** Sent by the Alerts page when it changes something the count depends on. */
export const ALERTS_CHANGED = "exorai:alerts-changed";

export function AlertBell() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const load = () => {
      if (!document.hidden) fetchAlerts().then((alerts) => setCount(alerts.warnings.length), () => {});
    };
    fetchAlerts().then((alerts) => setCount(alerts.warnings.length), () => {});
    const timer = setInterval(load, 30_000);
    window.addEventListener(ALERTS_CHANGED, load);
    return () => {
      clearInterval(timer);
      window.removeEventListener(ALERTS_CHANGED, load);
    };
  }, []);

  return (
    <Link
      href="/alerts"
      aria-label={count ? `Alerts: ${count} need attention` : "Alerts"}
      className="relative rounded-full p-2 hover:bg-raised"
    >
      <Bell className="size-4" aria-hidden />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] leading-4 font-bold text-white"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
