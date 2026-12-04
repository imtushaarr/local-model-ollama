import { ArrowRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { Switch } from "@/lib/api";
import { count, money } from "@/lib/format";

export function SwitchCard({ suggestion }: { suggestion: Switch }) {
  const { current, suggested, missing } = suggestion;

  return (
    <li className="space-y-2 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">
            {suggestion.keyName} · {suggestion.customerName} · {count(suggestion.requests)}{" "}
            {suggestion.requests === 1 ? "request" : "requests"}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 font-medium">
            {current.name}
            <ArrowRight className="size-4 text-muted" aria-label="switch to" />
            {suggested.name}
            <span className="text-sm font-normal text-muted">{suggested.providerName}</span>
          </p>
        </div>
        <p className="sm:text-right">
          <span className="block text-lg font-bold">Save {money(suggestion.savingUsd)}</span>
          <span className="text-sm text-muted">
            {suggestion.savingPercent}%: {money(current.costUsd)} → {money(suggested.costUsd)}
          </span>
        </p>
      </div>
      {(missing.length > 0 || suggestion.capabilitiesUnknown) && (
        <p className="flex gap-2 text-sm">
          <TriangleAlert className="size-4 shrink-0 text-amber-500" aria-hidden />
          {missing.length > 0
            ? `${suggested.name} does not support ${missing.join(" or ")}. Switch only if this application does not use ${missing.length > 1 ? "them" : "it"}.`
            : `${suggested.providerName} does not say what ${suggested.name} supports. Check before switching.`}
        </p>
      )}
      <p className="text-sm text-muted">
        To switch:{" "}
        {!suggestion.allowedOnKey && (
          <>
            allow {suggested.name} on the key in{" "}
            <Link href="/api-keys" className="text-accent">API Keys</Link>, then{" "}
          </>
        )}
        change the model your application asks for to <code className="rounded bg-raised px-1">{suggested.name}</code>.
      </p>
    </li>
  );
}
