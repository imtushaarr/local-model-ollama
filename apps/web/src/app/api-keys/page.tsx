import type { Metadata } from "next";
import { KeysPanel } from "./keys-panel";

export const metadata: Metadata = { title: "API Keys" };

export default function ApiKeysPage() {
  return <KeysPanel />;
}
