"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, ErrorText } from "@/components/ui";
import { api, type ApiKey, keyStatuses } from "@/lib/api";

export function CustomerKeys({ customerId }: { customerId: string }) {
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<ApiKey[]>("/api-keys")
      .then((all) => setKeys(all.filter((key) => key.customerId === customerId)))
      .catch((cause: Error) => setError(cause.message));
  }, [customerId]);

  return (
    <Card
      title="API keys"
      action={
        <Link href="/api-keys" className="text-sm text-accent">
          Manage in API Keys
        </Link>
      }
    >
      <ErrorText>{error}</ErrorText>
      {keys?.length === 0 && <p className="text-sm text-muted">No keys yet.</p>}
      <ul className="divide-y divide-border">
        {keys?.map((key) => (
          <li key={key.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <span>
              {key.name} <code className="text-muted">{key.keyPrefix}…</code>
            </span>
            <span className="text-muted">{keyStatuses[key.status]}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
