"use client";

import { Brain, CircleCheck, Lightbulb, PiggyBank, Tag } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, EmptyState, ErrorText, PageHeader, StatCard } from "@/components/ui";
import { api, type Optimization } from "@/lib/api";
import { count, money } from "@/lib/format";
import { ModelTable } from "./model-table";
import { SwitchCard } from "./switch-card";

export function OptimizationPanel() {
  const [data, setData] = useState<Optimization | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Optimization>("/optimization").then(setData, (cause: Error) => setError(cause.message));
  }, []);

  return (
    <>
      <PageHeader title="Optimization" description="Get actionable recommendations to switch models and save on costs." />
      <ErrorText>{error}</ErrorText>
      {!data && !error && <p className="text-sm text-muted">Looking at your usage…</p>}
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label={`Possible saving (${data.days}d)`}
              value={money(data.potentialSavingUsd)}
              hint="If every suggestion below were followed"
              icon={PiggyBank}
            />
            <StatCard label="Suggestions" value={String(data.switches.length + data.thinking.length)} icon={Lightbulb} />
            <StatCard label="Requests looked at" value={count(data.requests)} hint="Successful, on keys not revoked" icon={CircleCheck} />
          </div>

          {data.unpriced.length > 0 && (
            <Card title="Set prices first" description="A model without a price is never counted as free, so it cannot be compared.">
              <ul className="space-y-2">
                {data.unpriced.map((model) => (
                  <li key={model.id} className="flex flex-wrap items-center gap-3 text-sm">
                    <Tag className="size-4 text-amber-500" aria-hidden />
                    <span className="flex-1">
                      <span className="font-medium">{model.name}</span> <span className="text-muted">{model.providerName}</span>
                    </span>
                    <Link href={`/integrations/models/${model.id}`} className="font-medium text-accent">
                      Set price<span className="sr-only"> for {model.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card
            title="Cheaper models"
            description={`What each key's requests of the last ${data.days} days would cost on another of your models, at today's prices. Price is all that is compared: try the answers before switching.`}
          >
            {data.switches.length === 0 ? (
              <EmptyState
                icon={Lightbulb}
                title="No cheaper model to suggest"
                description={
                  data.requests === 0
                    ? "Suggestions appear once your keys have been used."
                    : data.unpriced.length > 0
                      ? "Suggestions need prices on both the model in use and a cheaper one."
                      : "Nothing else you have selected would save at least 10%."
                }
              />
            ) : (
              <ul className="divide-y divide-border">
                {data.switches.map((suggestion) => (
                  <SwitchCard key={suggestion.id} suggestion={suggestion} />
                ))}
              </ul>
            )}
          </Card>

          {data.thinking.length > 0 && (
            <Card title="Long replies from thinking models">
              <ul className="space-y-3">
                {data.thinking.map((tip) => (
                  <li key={tip.id} className="flex gap-3 text-sm">
                    <Brain className="size-5 shrink-0 text-accent" aria-hidden />
                    <p>
                      <span className="font-medium">
                        {tip.keyName} ({tip.customerName})
                      </span>{" "}
                      averages {count(tip.averageOutputTokens)} output tokens on {tip.model}. Thinking counts as output: where
                      a task does not need it, send <code className="rounded bg-raised px-1">{'"reasoning_effort": "none"'}</code>{" "}
                      with the request.
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <ModelTable models={data.models} days={data.days} />
        </>
      )}
    </>
  );
}
