import Link from "next/link";
import { Card } from "@/components/ui";
import { formatSize, type Optimization, trimPrice } from "@/lib/api";
import { count } from "@/lib/format";

const columns = ["Model", "Input / 1M", "Output / 1M", "Size", "Requests", "Average reply (tokens)", "Output tokens / s", "Supports"];

export function ModelTable({ models, days }: Pick<Optimization, "models" | "days">) {
  if (models.length === 0) {
    return (
      <p className="text-sm text-muted">
        Select models in <Link href="/integrations" className="text-accent">Integrations</Link> to compare them.
      </p>
    );
  }

  return (
    <Card
      title="Your models compared"
      description={`Speed and reply length are measured from the last ${days} days, including waiting and loading time.`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border">
              {columns.map((column, index) => (
                <th key={column} scope="col" className={`px-2 py-3 font-medium ${index > 0 && index < 7 ? "text-right" : ""}`}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {models.map((model) => (
              <tr key={model.id} className="border-b border-border last:border-0">
                <th scope="row" className="px-2 py-3 font-medium">
                  <Link href={`/integrations/models/${model.id}`} className="hover:text-accent">{model.name}</Link>
                  <span className="block text-xs font-normal text-muted">{model.providerName}</span>
                </th>
                {[
                  model.priced ? `$${trimPrice(model.inputPricePerMillionUsd)}` : "Not set",
                  model.priced ? `$${trimPrice(model.outputPricePerMillionUsd)}` : "Not set",
                  formatSize(model.sizeBytes),
                  count(model.requests),
                  model.averageOutputTokens === null ? "—" : count(model.averageOutputTokens),
                  model.outputTokensPerSecond === null ? "—" : String(model.outputTokensPerSecond),
                ].map((value, index) => (
                  <td key={index} className="px-2 py-3 text-right whitespace-nowrap">{value}</td>
                ))}
                <td className="px-2 py-3 text-muted">
                  {model.capabilities.filter((capability) => capability !== "completion").join(", ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
