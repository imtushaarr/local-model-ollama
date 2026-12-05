"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Tabs } from "@/components/tabs";
import { Card, ErrorText } from "@/components/ui";
import { api, type Dashboard } from "@/lib/api";
import { count, money } from "@/lib/format";

const ranges = [
  { value: 7, label: "7D" },
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
];

export function CustomerUsage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    api<Dashboard>(`/dashboard?${new URLSearchParams({ days: String(days), timezone })}`).then(
      (result) => {
        if (!current) return;
        setData(result);
        setError(null);
      },
      (cause: Error) => {
        if (current) setError(cause.message);
      },
    );
    return () => {
      current = false;
    };
  }, [days]);

  // Share of spend, or of requests while nothing has a price.
  const byCost = Number(data?.totals.costUsd) > 0;
  // Token counts make way on narrow screens.
  const wide = "hidden @xl:table-cell";
  const cell = "px-2 py-3 text-right whitespace-nowrap";
  const head = `${cell} font-medium`;

  return (
    <Card title="Customer usage" action={<Tabs label="Date range" options={ranges} value={days} onChange={setDays} />}>
      <ErrorText>{error}</ErrorText>
      {!data && !error && <p className="text-sm text-muted">Loading usage…</p>}
      {data && data.byCustomer.length === 0 && (
        <p className="py-6 text-center text-sm text-muted">No requests in the last {data.days} days.</p>
      )}
      {data && data.byCustomer.length > 0 && (
        <div className={`@container ${data.days === days ? "" : "opacity-50"}`}>
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="w-full px-2 py-3 font-medium">Customer</th>
                <th scope="col" className={head}>Requests</th>
                <th scope="col" className={`${head} ${wide}`}>Input tokens</th>
                <th scope="col" className={`${head} ${wide}`}>Output tokens</th>
                <th scope="col" className={head}>Spend</th>
                <th scope="col" className={head} title={byCost ? "Share of spend" : "Share of requests"}>
                  Share
                </th>
              </tr>
            </thead>
            <tbody>
              {data.byCustomer.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <th scope="row" className="w-full max-w-0 px-2 py-3 font-medium">
                    <Link href={`/customers/${row.id}`} className="line-clamp-2 wrap-anywhere text-accent">
                      {row.name}
                    </Link>
                  </th>
                  <td className={cell}>{count(row.requests)}</td>
                  <td className={`${cell} ${wide}`}>{count(row.inputTokens)}</td>
                  <td className={`${cell} ${wide}`}>{count(row.outputTokens)}</td>
                  <td className={cell}>{money(row.costUsd)}</td>
                  <td className={cell}>
                    {Math.round(
                      (byCost ? Number(row.costUsd) / Number(data.totals.costUsd) : row.requests / data.totals.requests) * 100,
                    )}
                    %
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
