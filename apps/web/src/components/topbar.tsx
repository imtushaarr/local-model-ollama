import { Account } from "./account";
import { AlertBell } from "./alert-bell";
import { ApiStatus } from "./api-status";

export function Topbar() {
  return (
    <header className="flex flex-wrap items-center justify-end gap-4 px-4 py-3 md:px-8">
      <ApiStatus />
      <AlertBell />
      <Account />
    </header>
  );
}
