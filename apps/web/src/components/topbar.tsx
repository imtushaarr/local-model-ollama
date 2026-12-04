import { Bell } from "lucide-react";
import Link from "next/link";
import { Account } from "./account";
import { ApiStatus } from "./api-status";

export function Topbar() {
  return (
    <header className="flex flex-wrap items-center justify-end gap-4 px-4 py-3 md:px-8">
      <ApiStatus />
      <Link href="/alerts" aria-label="Alerts" className="rounded-full p-2 hover:bg-raised">
        <Bell className="size-4" aria-hidden />
      </Link>
      <Account />
    </header>
  );
}
