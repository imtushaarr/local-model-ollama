"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";
import type { IssuedApiKey } from "@/lib/api";

/** The only time a key is shown. It is kept in memory and nowhere else. */
export function NewSecret({ issued, onDone }: { issued: IssuedApiKey; onDone: () => void }) {
  const [copied, setCopied] = useState<boolean | null>(null);

  return (
    <div role="status" className="space-y-3 rounded-xl border border-accent bg-raised p-4">
      <p className="text-sm font-medium">
        Copy the key “{issued.name}” now. It is not stored and cannot be shown again.
      </p>
      <code className="block rounded-lg border border-border bg-background p-3 text-sm break-all select-all">
        {issued.key}
      </code>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          onClick={() =>
            // The clipboard is missing outside secure contexts.
            Promise.resolve()
              .then(() => navigator.clipboard.writeText(issued.key))
              .then(
                () => setCopied(true),
                () => setCopied(false),
              )
          }
        >
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
        <Button onClick={onDone}>I have saved it</Button>
        {copied === false && <span className="text-sm text-red-500">Could not copy. Select the key instead.</span>}
      </div>
    </div>
  );
}
