import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { HostedProvider } from './provider.catalog.js';
import {
  ProviderKeyRejectedError,
  ProviderUnavailableError,
} from './provider.errors.js';
import type { DiscoveredModel } from './provider.errors.js';

const entry = z.object({
  id: z.string(),
  context_length: z.number().nullish(),
  context_window: z.number().nullish(),
});
// Most wrap the list in `data`; some answer with the list itself.
const modelList = z.union([
  z.object({ data: z.array(entry) }).transform((body) => body.data),
  z.array(entry),
]);

/**
 * Talks to providers that follow OpenAI's API. Their error text is never passed
 * on, since it may repeat part of the key.
 */
@Injectable()
export class OpenAiCompatibleClient {
  async verifyKey(label: string, provider: HostedProvider, apiKey: string) {
    if (!provider.keyCheckPath) return;
    const response = await this.get(
      label,
      provider,
      provider.keyCheckPath,
      apiKey,
    );
    await response.body?.cancel();
  }

  async listModels(
    label: string,
    provider: HostedProvider,
    apiKey: string,
  ): Promise<DiscoveredModel[]> {
    await this.verifyKey(label, provider, apiKey);
    const response = await this.get(label, provider, '/models', apiKey);
    const parsed = modelList.safeParse(await response.json().catch(() => null));
    if (!parsed.success) {
      throw new ProviderUnavailableError(
        `${label} sent a model list that could not be read`,
      );
    }
    // Names longer than the column are skipped, and repeats merged.
    const found = new Map<string, DiscoveredModel>();
    for (const model of parsed.data) {
      if (!model.id || model.id.length > 128) continue;
      const context = model.context_length ?? model.context_window;
      found.set(model.id, {
        name: model.id,
        sizeBytes: null,
        capabilities: [],
        contextLength:
          context && Number.isInteger(context) && context < 2 ** 31
            ? context
            : null,
      });
    }
    return [...found.values()];
  }

  private async get(
    label: string,
    provider: HostedProvider,
    path: string,
    apiKey: string,
  ) {
    let response: Response;
    try {
      response = await fetch(`${provider.baseUrl}${path}`, {
        headers: { authorization: `Bearer ${apiKey}` },
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ProviderUnavailableError(`Could not reach ${label}`);
    }
    if (response.ok) return response;
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) {
      throw new ProviderKeyRejectedError(`${label} rejected this API key`);
    }
    throw new ProviderUnavailableError(
      `${label} answered with HTTP ${response.status}`,
    );
  }
}
