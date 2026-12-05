import type { Instrumentation } from "next";

/** Reports failures while rendering or proxying on the web server. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { name, message, digest } = error as Error & { digest?: string };
  await fetch(`${process.env.API_URL ?? "http://127.0.0.1:4000"}/api/client-errors`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      source: "web",
      message: `${name}: ${message} (${context.routeType} ${context.routePath})`.slice(0, 500),
      // Without the query, which may hold what someone typed.
      path: request.path.split("?")[0].slice(0, 200),
      digest,
    }),
    signal: AbortSignal.timeout(5_000),
  }).catch(() => {
    // The health monitor notices an API that cannot be reached.
  });
};
