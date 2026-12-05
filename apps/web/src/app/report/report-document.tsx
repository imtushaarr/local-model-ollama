import type { Report } from "@/lib/api";
import { count, exactMoney, longDay } from "@/lib/format";

const columns = ["API key", "Model", "Requests", "Failed", "Input tokens", "Output tokens", "Amount (USD)"];

export function ReportDocument({ report, period }: { report: Report; period: string }) {
  const { totals, lines } = report;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: report.timezone });
  // A section for each customer, so a reader finds their own.
  const customers = Map.groupBy(lines, (line) => line.customer ?? "No customer");

  return (
    <article className="space-y-6 rounded-xl border border-border bg-surface p-8 text-sm print:rounded-none print:border-0 print:p-0">
      <header className="flex flex-wrap justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="text-lg font-semibold text-accent">{report.organization}</p>
          <h1 className="text-2xl font-bold">Usage report</h1>
        </div>
        <dl className="grid grid-cols-[auto_auto] content-start gap-x-4 gap-y-1">
          <dt className="text-muted">Period</dt>
          <dd>{period}</dd>
          <dt className="text-muted">Customer</dt>
          <dd>{report.customer ?? "All customers"}</dd>
          {report.apiKey && (
            <>
              <dt className="text-muted">API key</dt>
              <dd>{report.apiKey}</dd>
            </>
          )}
          <dt className="text-muted">Prepared</dt>
          <dd>{longDay(today)}</dd>
          <dt className="text-muted">Time zone</dt>
          <dd>{report.timezone}</dd>
        </dl>
      </header>

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 print:grid-cols-4">
        {[
          ["Amount", exactMoney(totals.costUsd)],
          ["Requests", `${count(totals.requests)}${totals.failed ? ` (${count(totals.failed)} failed)` : ""}`],
          ["Input tokens", count(totals.inputTokens)],
          ["Output tokens", count(totals.outputTokens)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-border p-3">
            <dt className="text-muted">{label}</dt>
            <dd className="text-lg font-bold break-words">{value}</dd>
          </div>
        ))}
      </dl>

      {lines.length === 0 && <p>No requests in this period.</p>}
      {[...customers].map(([customer, rows]) => (
        <section key={customer}>
          <h2 className="mb-2 font-semibold break-after-avoid">{customer}</h2>
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-left tabular-nums print:text-xs">
              <thead>
                <tr className="border-b border-border">
                  {columns.map((column, index) => (
                    <th key={column} scope="col" className={`px-2 py-2 font-medium ${index > 1 ? "text-right" : ""}`}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((line, index) => (
                  <tr key={index} className="break-inside-avoid border-b border-border">
                    <td className="px-2 py-2 print:py-1">{line.key ?? "—"}</td>
                    <td className="px-2 py-2 print:py-1">
                      {line.model}
                      <span className="block text-xs text-muted">{line.provider}</span>
                    </td>
                    {[count(line.requests), count(line.failed), count(line.input), count(line.output), exactMoney(line.cost)].map(
                      (value, cell) => (
                        <td key={cell} className="px-2 py-2 text-right print:py-1">{value}</td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {lines.length > 0 && (
        <p className="flex justify-between border-t-2 border-foreground pt-3 text-base font-bold break-inside-avoid">
          <span>Total</span>
          <span className="tabular-nums">{exactMoney(totals.costUsd)}</span>
        </p>
      )}
      <footer className="text-xs text-muted">
        Amounts are in US dollars, at the prices in force when each request was made. This is a record of usage, not a tax
        invoice.
      </footer>
    </article>
  );
}
