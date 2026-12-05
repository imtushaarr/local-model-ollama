/*
 * Sends errors to ERROR_WEBHOOK_URL (a Slack or Discord incoming webhook, or
 * anything accepting JSON). Without it, errors are only logged. Request
 * bodies, headers, prompts and replies are never included.
 */

export type ErrorSource = 'api' | 'web' | 'browser' | 'monitor';

const REPEAT_AFTER_MS = 10 * 60_000;
const HOUR = 60 * 60_000;
const PER_HOUR = 30;

export function scrub(text: string, limit: number) {
  return text
    .replace(/\b(exo_|sk-|gsk_|nvapi-)[A-Za-z0-9_-]+/g, '$1[hidden]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [hidden]')
    .replace(/(\w+:\/\/)[^/\s:@]+:[^/\s@]+@/g, '$1[hidden]@')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .slice(0, limit);
}

export class ErrorReporter {
  private readonly seen = new Map<string, number>();
  private readonly sent = new Map<ErrorSource, number[]>();

  constructor(
    private readonly options: {
      env?: NodeJS.ProcessEnv;
      send?: typeof fetch;
      now?: () => number;
      repeatAfterMs?: number;
    } = {},
  ) {}

  /** Never throws: reporting a failure must not cause another. */
  async report(source: ErrorSource, message: string, detail?: string) {
    // Read late, since .env is loaded after this module.
    const url = (this.options.env ?? process.env).ERROR_WEBHOOK_URL;
    if (!url) return;
    const summary = scrub(message, 500);
    if (!this.admit(source, `${source}:${summary}`)) return;
    const stack = detail ? scrub(detail, 2_000) : undefined;
    const text = `Exorai ${source} error: ${summary}`;
    try {
      const response = await (this.options.send ?? fetch)(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // Slack reads `text`, Discord reads `content`.
        body: JSON.stringify({
          text,
          content: text.slice(0, 1_900),
          source,
          message: summary,
          stack,
          at: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(5_000),
      });
      await response.body?.cancel();
      if (!response.ok) {
        console.warn(`Error webhook answered HTTP ${response.status}`);
      }
    } catch {
      console.warn('Could not reach the error webhook');
    }
  }

  /** Holds back repeats, and floods. Each source has an allowance of its own. */
  private admit(source: ErrorSource, signature: string) {
    const now = (this.options.now ?? Date.now)();
    const repeat = this.options.repeatAfterMs ?? REPEAT_AFTER_MS;
    for (const [key, at] of this.seen) {
      if (now - at >= repeat) this.seen.delete(key);
    }
    if (this.seen.has(signature)) return false;
    const recent = (this.sent.get(source) ?? []).filter(
      (at) => now - at < HOUR,
    );
    if (recent.length >= PER_HOUR) return false;
    this.sent.set(source, [...recent, now]);
    this.seen.set(signature, now);
    return true;
  }
}

export const errorReporter = new ErrorReporter();
