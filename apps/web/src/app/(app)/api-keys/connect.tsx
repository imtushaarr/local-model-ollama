import { Card } from "@/components/ui";

/**
 * Where other programs reach the gateway. Deployed, the web app's own address
 * serves it. In development that would be Next's proxy, which is meant for these
 * pages only, so the API is named directly. Read in the browser alone.
 */
const gatewayUrl = () =>
  process.env.NODE_ENV === "development" ? "http://127.0.0.1:4000/api/v1" : `${window.location.origin}/api/v1`;

const isThisComputer = (url: string) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);

const example = (baseUrl: string, model: string) => `curl ${baseUrl}/chat/completions \\
  -H "Authorization: Bearer $EXORAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "${model}", "messages": [{"role": "user", "content": "Hello"}]}'`;

/** `model`: one the account has, so that the example can be run as it is. */
export function Connect({ model = "MODEL_NAME" }: { model?: string }) {
  const baseUrl = gatewayUrl();
  return (
    <Card title="Use a key" description="Works with OpenAI client libraries: set the base URL and your Exorai key">
      <p className="text-sm">
        Base URL <code className="rounded bg-raised px-2 py-1 wrap-anywhere">{baseUrl}</code>
      </p>
      <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-background p-3 text-xs">
        {example(baseUrl, model)}
      </pre>
      <p className="mt-3 text-sm text-muted">
        <code className="wrap-anywhere">GET {baseUrl}/models</code> lists what a key may call.
        {isThisComputer(baseUrl) && " This address works on this computer only."}
      </p>
    </Card>
  );
}
