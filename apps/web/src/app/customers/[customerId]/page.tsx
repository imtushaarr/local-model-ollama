import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerDetail } from "./customer-detail";

export const metadata: Metadata = { title: "Customer" };

const loading = <p className="text-sm text-muted">Loading customer…</p>;

export default function CustomerPage({ params }: PageProps<"/customers/[customerId]">) {
  return (
    <Suspense fallback={loading}>
      {params.then(({ customerId }) => (
        <CustomerDetail key={customerId} customerId={customerId} />
      ))}
    </Suspense>
  );
}
