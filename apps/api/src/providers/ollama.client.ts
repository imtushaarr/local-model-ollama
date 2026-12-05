import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AddressNotAllowedError, providerFetch } from './address-policy.js';
import { ProviderUnavailableError } from './provider.errors.js';
import type { DiscoveredModel } from './provider.errors.js';

const version = z.object({ version: z.string() });

const tags = z.object({
  models: z.array(
    z.object({
      name: z.string().min(1).max(128),
      size: z.number().int().nonnegative().optional(),
      capabilities: z.array(z.string()).optional(),
    }),
  ),
});

const progress = z.object({
  status: z.string().optional(),
  digest: z.string().optional(),
  total: z.number().nonnegative().optional(),
  completed: z.number().nonnegative().optional(),
  error: z.string().optional(),
});

/** Bytes over every layer of a download announced so far. */
export interface PullProgress {
  totalBytes: number;
  completedBytes: number;
}

// A download may take hours, but should never fall silent for this long.
const PULL_SILENCE_MS = 120_000;

const details = z.object({
  capabilities: z.array(z.string()).optional(),
  model_info: z.record(z.string(), z.unknown()).optional(),
});

@Injectable()
export class OllamaClient {
  async version(baseUrl: string): Promise<string> {
    return (await this.request(baseUrl, '/api/version', version)).version;
  }

  async listModels(baseUrl: string): Promise<DiscoveredModel[]> {
    const { models } = await this.request(baseUrl, '/api/tags', tags);
    const found: DiscoveredModel[] = [];
    // One at a time: a local server should not be flooded.
    for (const model of models) {
      // Details are a bonus. A model is still listed if they cannot be read.
      const extra = await this.request(baseUrl, '/api/show', details, {
        model: model.name,
      }).catch(() => undefined);
      found.push({
        name: model.name,
        sizeBytes: model.size ?? null,
        capabilities: extra?.capabilities ?? model.capabilities ?? [],
        contextLength: contextLength(extra?.model_info),
      });
    }
    return found;
  }

  /** Downloads a model, reporting progress until Ollama confirms success. */
  async pull(
    baseUrl: string,
    name: string,
    signal: AbortSignal,
    onProgress: (progress: PullProgress) => void,
  ) {
    const silence = new AbortController();
    let timer = setTimeout(() => silence.abort(), PULL_SILENCE_MS);
    const layers = new Map<string, PullProgress>();
    let succeeded = false;

    const read = (line: string) => {
      if (!line.trim()) return;
      const parsed = progress.safeParse(parseJson(line));
      if (!parsed.success) return;
      const { status, digest, total, completed, error } = parsed.data;
      if (error) {
        throw new ProviderUnavailableError(`Ollama: ${error.slice(0, 300)}`);
      }
      succeeded ||= status === 'success';
      if (!digest || total === undefined) return;
      layers.set(digest, { totalBytes: total, completedBytes: completed ?? 0 });
      const sum = { totalBytes: 0, completedBytes: 0 };
      for (const layer of layers.values()) {
        sum.totalBytes += layer.totalBytes;
        sum.completedBytes += layer.completedBytes;
      }
      onProgress(sum);
    };

    try {
      const response = await providerFetch(`${baseUrl}/api/pull`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: name, stream: true }),
        redirect: 'error',
        signal: AbortSignal.any([signal, silence.signal]),
      });
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        throw new ProviderUnavailableError(
          `Ollama answered with HTTP ${response.status}`,
        );
      }
      const decoder = new TextDecoder();
      let buffered = '';
      for await (const chunk of response.body) {
        clearTimeout(timer);
        timer = setTimeout(() => silence.abort(), PULL_SILENCE_MS);
        buffered += decoder.decode(chunk as Uint8Array, { stream: true });
        const lines = buffered.split('\n');
        buffered = lines.pop()!;
        lines.forEach(read);
      }
      read(buffered);
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      if (error instanceof ProviderUnavailableError) throw error;
      throw new ProviderUnavailableError(
        silence.signal.aborted
          ? 'The download stalled'
          : 'The connection to Ollama was lost',
      );
    } finally {
      clearTimeout(timer);
    }
    if (!succeeded) {
      throw new ProviderUnavailableError('The download did not finish');
    }
  }

  private async request<T>(
    baseUrl: string,
    path: string,
    schema: z.ZodType<T>,
    body?: object,
  ): Promise<T> {
    let response: Response;
    try {
      response = await providerFetch(`${baseUrl}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      if (error instanceof AddressNotAllowedError) throw error;
      throw new ProviderUnavailableError(
        error instanceof Error && error.name === 'TimeoutError'
          ? 'Ollama did not answer in time'
          : 'Could not connect to Ollama at this address',
      );
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new ProviderUnavailableError(
        `Ollama answered with HTTP ${response.status}`,
      );
    }
    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) {
      throw new ProviderUnavailableError(
        'The server at this address did not answer like Ollama',
      );
    }
    return parsed.data;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Ollama reports it as `<architecture>.context_length`. */
function contextLength(info: Record<string, unknown> | undefined) {
  const value =
    info?.[`${String(info['general.architecture'])}.context_length`];
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : null;
}
