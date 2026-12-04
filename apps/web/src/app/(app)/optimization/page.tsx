import type { Metadata } from "next";
import { OptimizationPanel } from "./optimization-panel";

export const metadata: Metadata = { title: "Optimization" };

export default function OptimizationPage() {
  return <OptimizationPanel />;
}
