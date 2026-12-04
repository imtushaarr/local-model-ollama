import type { Metadata } from "next";
import { ProvidersPanel } from "./providers-panel";

export const metadata: Metadata = { title: "Integrations" };

export default function IntegrationsPage() {
  return <ProvidersPanel />;
}
