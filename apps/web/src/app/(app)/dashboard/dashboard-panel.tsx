"use client";

import { Activity, CalendarClock, ChartColumn, Coins, DollarSign, Download, FileText } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Tabs } from "@/components/tabs";
import { Button, Card, EmptyState, ErrorText, PageHeader, StatCard } from "@/components/ui";
import { api, type Dashboard } from "@/lib/api";
import { compact, count, duration, money } from "@/lib/format";
import { Breakdown } from "./breakdown";
import { ExportDialog } from "./export-dialog";
import { Recent } from "./recent";
import { UsageChart } from "./usage-chart";

const ranges = [
  { value: 7, label: "7D" },
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
];

const fetchDashboard = (days: number) => {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return api<Dashboard>(`/dashboard?${new URLSearchParams({ days: String(days), timezone })}`);
};

export function DashboardPanel() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Dashboard | null>(null);
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Usage arrives as keys are used, so keep asking.
  useEffect(() => {
    let current = true;
    let latest = 0;
    const load = () => {
      const request = ++latest;
      fetchDashboard(days).then(
        (result) => {
          if (!current || request !== latest) return;
          setData(result);
          setError(null);
        },
        (cause: Error) => {
          if (current && request === latest) setError(cause.message);
        },
      );
    };
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 5000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [days]);

  const totals = data?.totals;
  const tokens = totals ? Number(totals.inputTokens) + Number(totals.outputTokens) : 0;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Usage and spend across your API keys. Updates every few seconds."
        actions={
          <>
            <Button onClick={() => setExporting("csv")}>
              <Download className="size-4" aria-hidden /> Export CSV
            </Button>
            <Button onClick={() => setExporting("pdf")}>
              <FileText className="size-4" aria-hidden /> Export PDF
            </Button>
          </>
        }
      />
      {exporting && <ExportDialog format={exporting} onClose={() => setExporting(null)} />}
      <Tabs label="Date range" options={ranges} value={days} onChange={setDays} />
      <ErrorText>{error}</ErrorText>
      {!data && !error && <p className="text-sm text-muted">Loading usage…</p>}
      {data && totals && (
        // The previous range stays on screen, dimmed, until the new one arrives.
        <div className={`space-y-6 ${data.days === days ? "" : "opacity-50"}`}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={`Spend (${data.days}d)`}
              value={money(totals.costUsd)}
              hint={`${money(data.month.spentUsd)} this month`}
              icon={DollarSign}
            />
            <StatCard
              label={`Requests (${data.days}d)`}
              value={count(totals.requests)}
              hint={`${count(totals.failed)} failed · ${duration(totals.averageLatencyMs)} average response`}
              icon={Activity}
            />
            <StatCard
              label={`Tokens (${data.days}d)`}
              value={compact(tokens)}
              hint={`${count(totals.inputTokens)} input · ${count(totals.outputTokens)} output`}
              icon={Coins}
            />
            <StatCard
              label="Month forecast"
              value={money(data.month.forecastUsd)}
              hint="At this month's daily average so far"
              icon={CalendarClock}
            />
          </div>
          {totals.requests > 0 && Number(totals.costUsd) === 0 && (
            <p className="text-sm text-muted">
              These requests cost $0 because no price applied to them. Set a price on a key in{" "}
              <Link href="/api-keys" className="text-accent">
                API Keys
              </Link>{" "}
              to track spend from now on.
            </p>
          )}
          {totals.requests === 0 ? (
            <Card>
              <EmptyState
                icon={ChartColumn}
                title={`No requests in the last ${data.days} days`}
                description="Usage appears here as soon as one of your API keys is used."
                action={
                  <Link href="/api-keys" className="text-sm font-medium text-accent">
                    Go to API Keys
                  </Link>
                }
              />
            </Card>
          ) : (
            <>
              <UsageChart daily={data.daily} />
              <Breakdown data={data} />
              <Recent requests={data.recent} />
            </>
          )}
        </div>
      )}
    </>
  );
}
