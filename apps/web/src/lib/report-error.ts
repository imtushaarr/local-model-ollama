const reported = new Set<string>();

/** Tells the API of a failure in the browser, once per message and page load. */
export function reportError(error: unknown, digest?: string) {
  const message = (error instanceof Error ? `${error.name}: ${error.message}` : String(error)).slice(0, 500);
  if (reported.has(message) || reported.size >= 10) return;
  reported.add(message);
  void fetch("/api/client-errors", {
    method: "POST",
    headers: { "content-type": "application/json" },
    // The path only: a query may hold what someone typed.
    body: JSON.stringify({ source: "browser", message, path: location.pathname.slice(0, 200), digest }),
    keepalive: true,
  }).catch(() => {});
}
