"use client";

import {
  Bell,
  KeyRound,
  LayoutDashboard,
  Lightbulb,
  Link2,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/integrations", label: "Integrations", icon: Link2 },
  { href: "/api-keys", label: "API Keys", icon: KeyRound },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/optimization", label: "Optimization", icon: Lightbulb },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);

  // On a phone the menu is a strip that scrolls: bring this page's link into it.
  useEffect(() => {
    const strip = nav.current;
    const link = strip?.querySelector("[aria-current=page]");
    if (!strip || !link) return;
    const outer = strip.getBoundingClientRect();
    const inner = link.getBoundingClientRect();
    strip.scrollLeft += inner.left - outer.left - (outer.width - inner.width) / 2;
  }, [pathname]);

  return (
    <aside className="border-b border-border bg-surface md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-r md:border-b-0">
      <Link
        href="/dashboard"
        className="block px-5 py-4 text-lg font-semibold text-accent md:border-b md:border-border"
      >
        Exorai
      </Link>
      <nav ref={nav} aria-label="Main" className="flex gap-1 overflow-x-auto p-2 md:flex-col md:p-3">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                active ? "bg-raised text-accent" : "hover:bg-raised"
              }`}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
