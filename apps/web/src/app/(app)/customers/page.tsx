import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { CustomerUsage } from "./customer-usage";
import { CustomersPanel } from "./customers-panel";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage() {
  return (
    <>
      <PageHeader title="Customers" description="Your projects and customers, and their usage" />
      <CustomersPanel />
      <CustomerUsage />
    </>
  );
}
