import type { Metadata } from "next";
import { Card, DataTable, PageHeader } from "@/components/ui";
import { CustomersPanel } from "./customers-panel";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage() {
  return (
    <>
      <PageHeader title="Customers" description="Your projects and customers, and their usage" />
      <CustomersPanel />
      <Card title="Customer Usage">
        <DataTable
          columns={["Customer", "Requests", "Input Tokens", "Output Tokens", "Cost", "% Total"]}
          emptyMessage="No customer usage data yet."
        />
      </Card>
    </>
  );
}
