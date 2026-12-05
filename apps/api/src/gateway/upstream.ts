import { AddressNotAllowedError } from '../providers/address-policy.js';
import { UpstreamError } from './gateway.error.js';

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
// The caller's own mistakes, which the provider's explanation helps to fix.
const CALLER_ERRORS = new Set([400, 404, 413, 422]);

export interface UpstreamRequest {
  url: string;
  headers?: Record<string, string>;
  body: object;
  timeoutMs: number;
  retries: number;
  signal: AbortSignal;
  /** Never to appear in anything passed back. */
  secret?: string;
  /** For an address a user chose, one that restricts where it may lead. */
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
}

/**
 * A provider's answer in progress. The timeout restarts whenever data arrives,
 * so it limits silence in a stream and the whole wait for a single answer.
 */
export interface Upstream {
  json(): Promise<unknown>;
  lines(): AsyncIterable<string>;
}

/** Retries only failures that happen before the provider starts answering. */
export async function send(request: UpstreamRequest): Promise<Upstream> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await attemptOnce(request);
    } catch (error) {
      const again =
        error instanceof UpstreamError &&
        error.retryable &&
        attempt < request.retries;
      if (!again) throw error;
      await pause(250 * 2 ** attempt, request.signal);
    }
  }
}

async function attemptOnce(request: UpstreamRequest): Promise<Upstream> {
  const silence = new AbortController();
  let timer: NodeJS.Timeout;
  const restart = () => {
    clearTimeout(timer);
    timer = setTimeout(() => silence.abort(), request.timeoutMs);
  };
  const finish = () => clearTimeout(timer);

  const failure = (error: unknown) => {
    finish();
    if (request.signal.aborted) return request.signal.reason as Error;
    if (silence.signal.aborted) {
      return new UpstreamError(
        504,
        `The model did not answer within ${request.timeoutMs} ms`,
        false,
        'timeout',
      );
    }
    if (error instanceof UpstreamError) return error;
    if (error instanceof AddressNotAllowedError) {
      return new UpstreamError(502, error.message);
    }
    return new UpstreamError(
      502,
      'The connection to the provider failed',
      true,
    );
  };

  restart();
  let response: Response;
  try {
    response = await (request.fetch ?? fetch)(request.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...request.headers },
      body: JSON.stringify(request.body),
      redirect: 'error',
      signal: AbortSignal.any([request.signal, silence.signal]),
    });
    if (!response.ok || !response.body) {
      throw await refusal(response, request.secret);
    }
  } catch (error) {
    throw failure(error);
  }

  return {
    async json() {
      try {
        return (await response.json()) as unknown;
      } catch (error) {
        throw failure(error);
      } finally {
        finish();
      }
    },
    async *lines() {
      const decoder = new TextDecoder();
      let buffered = '';
      try {
        for await (const chunk of response.body!) {
          restart();
          buffered += decoder.decode(chunk as Uint8Array, { stream: true });
          const lines = buffered.split('\n');
          buffered = lines.pop()!;
          yield* lines;
        }
        if (buffered) yield buffered;
      } catch (error) {
        throw failure(error);
      } finally {
        finish();
      }
    },
  };
}

async function refusal(response: Response, secret?: string) {
  const { status } = response;
  const text = await response.text().catch(() => '');
  if (status === 401 || status === 403) {
    return new UpstreamError(502, 'The provider refused the connection’s key');
  }
  if (CALLER_ERRORS.has(status)) {
    const detail = redact(explanation(text), secret);
    return new UpstreamError(
      status,
      detail || `The provider answered ${status}`,
    );
  }
  return new UpstreamError(
    status === 429 ? 429 : 502,
    `The provider answered with HTTP ${status}`,
    RETRYABLE.has(status),
  );
}

export function explanation(text: string): string {
  const body = parseJson(text) as {
    error?: string | { message?: string };
    message?: string;
  } | null;
  const found =
    typeof body?.error === 'string'
      ? body.error
      : (body?.error?.message ?? body?.message);
  return typeof found === 'string' ? found : '';
}

export function redact(text: string, secret?: string) {
  return (secret ? text.replaceAll(secret, '[key]') : text).slice(0, 500);
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason as Error);
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason as Error);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}
