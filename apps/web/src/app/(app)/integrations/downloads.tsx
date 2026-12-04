import { Button } from "@/components/ui";
import { type Download, formatSize } from "@/lib/api";

export function Downloads({
  downloads,
  onRetry,
  onRemove,
}: {
  downloads: Download[];
  onRetry: (name: string) => void;
  onRemove: (name: string) => void;
}) {
  if (!downloads.length) return null;
  return (
    <ul aria-label="Downloads" className="mt-4 space-y-3">
      {downloads.map(({ name, status, totalBytes, completedBytes, error }) => (
        <li key={name} className="flex items-center gap-3 rounded-lg border border-border p-3 text-sm">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-mono">{name}</p>
            {status === "downloading" && (
              <progress
                aria-label={`Downloading ${name}`}
                value={totalBytes ? completedBytes : undefined}
                max={totalBytes || 1}
                className="h-1.5 w-full accent-accent-solid"
              />
            )}
            <p className={status === "failed" ? "text-red-500" : "text-muted"}>
              {status === "queued" && "Waiting for the download before it"}
              {status === "failed" && error}
              {status === "downloading" &&
                (totalBytes ? `${formatSize(completedBytes)} of ${formatSize(totalBytes)}` : "Starting…")}
            </p>
          </div>
          {status === "failed" && <Button onClick={() => onRetry(name)}>Retry</Button>}
          <Button aria-label={`${status === "failed" ? "Dismiss" : "Cancel"} ${name}`} onClick={() => onRemove(name)}>
            {status === "failed" ? "Dismiss" : "Cancel"}
          </Button>
        </li>
      ))}
    </ul>
  );
}
