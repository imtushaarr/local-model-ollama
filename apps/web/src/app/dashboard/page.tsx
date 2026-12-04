import { Activity, CalendarClock, ChartLine, Cpu, DollarSign, Download, FileText, Lightbulb } from "lucide-react";
import type { Metadata } from "next";
import { RangeTabs } from "@/components/range-tabs";
import { Card, DataTable, EmptyState, PageHeader, SoonButton, StatCard } from "@/components/ui";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Your AI spending overview"
        actions={
          <>
            <SoonButton>
              <Download className="size-4" aria-hidden /> Export CSV
            </SoonButton>
            <SoonButton>
              <FileText className="size-4" aria-hidden /> Export PDF
            </SoonButton>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total Spend (30d)" value="$0.00" icon={DollarSign} />
            <StatCard label="Total Requests" value="0" hint="Across 0 integrations" icon={Activity} />
            <StatCard label="Top Provider" value="—" icon={Cpu} />
            <StatCard label="Month Forecast" value="$0.00" hint="Based on current pace" icon={CalendarClock} />
          </div>
          <Card title="Daily Spend" action={<RangeTabs />}>
            <EmptyState
              icon={ChartLine}
              title="No spend data yet"
              description="Daily spend will be charted here once an integration sends usage."
            />
          </Card>
          <Card title="Usage by Model">
            <DataTable
              columns={["Model", "Provider", "Requests", "Spend", "% Total"]}
              emptyMessage="No model usage yet."
            />
          </Card>
        </div>
        <div>
          <Card title="Savings Opportunity">
            <EmptyState
              icon={Lightbulb}
              title="Nothing to suggest yet"
              description="Cheaper model options will appear once there is usage to analyze."
            />
          </Card>
        </div>
      </div>
    </>
  );
}
