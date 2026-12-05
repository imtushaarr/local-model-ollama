"use client";

import { Activity, CalendarClock, ChartColumn, Coins, DollarSign } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, EmptyState, ErrorText, PageHeader, StatCard } from "@/components/ui";
import { api, type Dashboard } from "@/lib/api";
import { compact, count, duration, money } from "@/lib/format";
import { Breakdown } from "./breakdown";
import { ExportDialog } from "./export-dialog";
import { ExportMenu, type ExportFormat } from "./export-menu";
import { describe, type Range, rangeKey, RangePicker } from "./range";
import { Recent } from "./recent";
import { UsageChart } from "./usage-chart";

const fetchDashboard = (range: Range) => {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const asked = "days" in range ? { days: String(range.days) } : range;
  return api<Dashboard>(`/dashboard?${new URLSearchParams({ ...asked, timezone })}`);
};

export function DashboardPanel() {
  const [range, setRange] = useState<Range>({ days: 30 });
  // Kept with what was asked for, which says whether it is still current.
  const [loaded, setLoaded] = useState<{ range: Range; data: Dashboard } | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Usage arrives as keys are used, so keep asking.
  useEffect(() => {
    let current = true;
    let latest = 0;
    const load = () => {
      const request = ++latest;
      fetchDashboard(range).then(
        (result) => {
          if (!current || request !== latest) return;
          setLoaded({ range, data: result });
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
  }, [range]);

  const data = loaded?.data;
  const period = loaded && describe(loaded.range);
  const totals = data?.totals;
  const tokens = totals ? Number(totals.inputTokens) + Number(totals.outputTokens) : 0;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Usage and spend across your API keys. Updates every few seconds."
        actions={<ExportMenu onChoose={setExporting} />}
      />
      {exporting && <ExportDialog format={exporting} onClose={() => setExporting(null)} />}
      <RangePicker value={range} onChange={setRange} />
      <ErrorText>{error}</ErrorText>
      {!data && !error && <p className="text-sm text-muted">Loading usage…</p>}
      {loaded && data && period && totals && (
        // The previous range stays on screen, dimmed, until the new one arrives.
        <div className={`space-y-6 ${rangeKey(loaded.range) === rangeKey(range) ? "" : "opacity-50"}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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
                title={`No requests ${"days" in loaded.range ? `in ${period}` : "on these dates"}`}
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
              <Breakdown data={data} period={period} />
              <Recent requests={data.recent} />
            </>
          )}
        </div>
      )}
    </>
  );
}
