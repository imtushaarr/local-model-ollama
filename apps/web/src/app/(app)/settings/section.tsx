import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** A setting: its icon and name, an action beside them, and anything more below. */
export function Section({
  icon: Icon,
  title,
  description,
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Icon className="size-5 shrink-0" aria-hidden />
          <div className="min-w-0">
            <h2 className="font-semibold">{title}</h2>
            <p className="text-sm break-all text-muted">{description}</p>
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
