import { Bell, User } from "lucide-react";
import Link from "next/link";
import { ApiStatus } from "./api-status";

export function Topbar() {
  return (
    <header className="flex items-center justify-end gap-4 px-4 py-3 md:px-8">
      <ApiStatus />
      <Link href="/alerts" aria-label="Alerts" className="rounded-full p-2 hover:bg-raised">
        <Bell className="size-4" aria-hidden />
      </Link>
      <Link href="/settings" aria-label="Account" className="rounded-full bg-raised p-2">
        <User className="size-4 text-muted" aria-hidden />
      </Link>
    </header>
  );
}
