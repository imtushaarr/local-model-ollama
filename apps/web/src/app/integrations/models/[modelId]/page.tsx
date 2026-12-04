import type { Metadata } from "next";
import { Suspense } from "react";
import { ModelDetailView } from "./model-detail";

export const metadata: Metadata = { title: "Model" };

const loading = <p className="text-sm text-muted">Loading model…</p>;

export default function ModelPage({ params }: PageProps<"/integrations/models/[modelId]">) {
  return (
    <Suspense fallback={loading}>
      {params.then(({ modelId }) => (
        <ModelDetailView key={modelId} modelId={modelId} />
      ))}
    </Suspense>
  );
}
