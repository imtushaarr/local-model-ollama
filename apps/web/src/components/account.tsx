"use client";

import { LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export function Account() {
  const [email, setEmail] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<{ email: string }>("/auth/me").then(
      (user) => setEmail(user.email),
      () => {},
    );
  }, []);

  async function logOut() {
    try {
      await api("/auth/sign-out", { method: "POST" });
      // A full load on purpose: it drops everything the last session had in memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    } catch {
      // Still signed in, so say so rather than pretend.
      setFailed(true);
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-3 text-sm">
      <span className="max-w-48 min-w-0 truncate text-muted">{email}</span>
      <button
        type="button"
        onClick={() => void logOut()}
        className="flex shrink-0 items-center gap-2 rounded-lg bg-raised px-3 py-1.5 text-xs font-medium"
      >
        <LogOut className="size-4" aria-hidden />
        {failed ? "Could not log out. Retry" : "Log out"}
      </button>
    </div>
  );
}
