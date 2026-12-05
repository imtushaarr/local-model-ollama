import { Card } from "@/components/ui";

// The API itself, not the web app's proxy, which is meant for these pages only.
const BASE_URL = "http://127.0.0.1:4000/api/v1";

const example = (model: string) => `curl ${BASE_URL}/chat/completions \\
  -H "Authorization: Bearer $EXORAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "${model}", "messages": [{"role": "user", "content": "Hello"}]}'`;

/** `model`: one the account has, so that the example can be run as it is. */
export function Connect({ model = "MODEL_NAME" }: { model?: string }) {
  return (
    <Card title="Use a key" description="Works with OpenAI client libraries: set the base URL and your Exorai key">
      <p className="text-sm">
        Base URL <code className="rounded bg-raised px-2 py-1 wrap-anywhere">{BASE_URL}</code>
      </p>
      <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-background p-3 text-xs">{example(model)}</pre>
      <p className="mt-3 text-sm text-muted">
        <code className="wrap-anywhere">GET {BASE_URL}/models</code> lists what a key may call. This address works on this computer only.
      </p>
    </Card>
  );
}
