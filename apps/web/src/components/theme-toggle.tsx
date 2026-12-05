"use client";

import { CircleCheck, Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { THEME_KEY } from "@/lib/theme";

type Theme = "light" | "dark" | "system";

const options = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readTheme(): Theme {
  const value = document.documentElement.getAttribute("data-theme");
  return value === "light" || value === "dark" ? value : "system";
}

function applyTheme(theme: Theme) {
  if (theme === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage can be blocked; the choice then lasts until reload.
  }
  listeners.forEach((listener) => listener());
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as const);

  return (
    <div role="group" aria-label="Theme mode" className="flex flex-wrap gap-1.5 sm:gap-2">
      {options.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => applyTheme(value)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm font-medium sm:gap-2 sm:px-3 ${
            theme === value ? "border-accent text-accent" : "border-border bg-raised"
          }`}
        >
          <Icon className="size-4" aria-hidden />
          {label}
          {/* A mark, so that the choice does not rest on color alone. */}
          {theme === value && <CircleCheck className="size-4 fill-accent-solid text-on-accent" aria-hidden />}
        </button>
      ))}
    </div>
  );
}
