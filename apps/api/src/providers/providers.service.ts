import { randomUUID } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { CredentialCipher } from '../common/credential-cipher.js';
import {
  FOREIGN_KEY_VIOLATION,
  isDatabaseError,
  UNIQUE_VIOLATION,
} from '../common/database-errors.js';
import { Model } from '../database/entities/model.entity.js';
import { Provider } from '../database/entities/provider.entity.js';
import { isInstalled } from './installed.js';
import { OllamaClient } from './ollama.client.js';
import { OpenAiCompatibleClient } from './openai-compatible.client.js';
import { ProviderCatalog } from './provider.catalog.js';
import { assertAllowedAddress } from './address-policy.js';
import {
  ProviderKeyRejectedError,
  ProviderUnavailableError,
} from './provider.errors.js';
import type { DiscoveredModel } from './provider.errors.js';
import type { CreateProvider, UpdateProvider } from './provider.schemas.js';

@Injectable()
export class ProvidersService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly ollama: OllamaClient,
    private readonly openai: OpenAiCompatibleClient,
    private readonly catalog: ProviderCatalog,
    private readonly cipher: CredentialCipher,
  ) {}

  private get providers() {
    return this.dataSource.getRepository(Provider);
  }

  list(organizationId: string) {
    return this.providers.find({
      where: { organizationId },
      order: { createdAt: 'ASC' },
    });
  }

  async get(organizationId: string, id: string) {
    const provider = await this.providers.findOneBy({ id, organizationId });
    if (!provider) throw new NotFoundException('Provider not found');
    return provider;
  }

  /**
   * A hosted provider is saved only once its key has fetched the model list.
   * Ollama is saved regardless, and shown as unhealthy until it answers.
   */
  async create(organizationId: string, input: CreateProvider) {
    const id = randomUUID();
    const name =
      input.name ?? (await this.freeName(organizationId, input.type));
    if (input.type === 'ollama') {
      await assertAllowedAddress(input.baseUrl).catch((error: Error) => {
        throw new BadRequestException(error.message);
      });
      await this.unique(() =>
        this.providers.insert({ ...input, id, name, organizationId }),
      );
    } else {
      const found = await this.fetchHosted(input.type, input.apiKey);
      await this.unique(() =>
        this.dataSource.transaction(async (manager) => {
          await manager.insert(Provider, {
            id,
            organizationId,
            name,
            type: input.type,
            encryptedCredentials: this.cipher.encrypt(
              input.apiKey,
              context(organizationId, id),
            ),
          });
          await this.saveModels(manager, organizationId, id, found);
        }),
      );
    }
    return this.get(organizationId, id);
  }

  /** Renames a provider or replaces its key, which is checked first. */
  async update(organizationId: string, id: string, changes: UpdateProvider) {
    const provider = await this.get(organizationId, id);
    const { name, apiKey } = changes;
    let encryptedCredentials: string | undefined;
    if (apiKey) {
      if (!this.catalog.hosted(provider.type)) {
        throw new BadRequestException('This provider does not use an API key');
      }
      await this.fetchHosted(provider.type, apiKey);
      encryptedCredentials = this.cipher.encrypt(
        apiKey,
        context(organizationId, id),
      );
    }
    if (name || encryptedCredentials) {
      await this.unique(() =>
        this.providers.update(
          { id, organizationId },
          { name, encryptedCredentials },
        ),
      );
    }
    return this.get(organizationId, id);
  }

  async remove(organizationId: string, id: string) {
    await this.get(organizationId, id);
    try {
      await this.providers.delete({ id, organizationId });
    } catch (error) {
      if (isDatabaseError(error, FOREIGN_KEY_VIOLATION)) {
        throw new ConflictException(
          'This provider has usage history and cannot be removed',
        );
      }
      throw error;
    }
  }

  /** Records the result either way; an unreachable provider is not an error here. */
  async checkHealth(organizationId: string, id: string) {
    const provider = await this.get(organizationId, id);
    try {
      const hosted = this.catalog.hosted(provider.type);
      if (!hosted) await this.ollama.version(requireBaseUrl(provider));
      else await this.discover(provider);
      await this.saveHealth(provider, null);
    } catch (error) {
      if (!(error instanceof ProviderUnavailableError)) throw error;
      await this.saveHealth(provider, error.message);
    }
    return this.get(organizationId, id);
  }

  async listModels(organizationId: string, providerId: string) {
    const provider = await this.get(organizationId, providerId);
    const models = await this.dataSource.getRepository(Model).find({
      where: { organizationId, providerId },
      order: { name: 'ASC' },
    });
    return models.map((model) =>
      Object.assign(model, { installed: isInstalled(model, provider) }),
    );
  }

  /**
   * Adds newly found models (disabled) and refreshes what the provider reports
   * about known ones. Choices such as enabled and prices are left alone.
   */
  async syncModels(organizationId: string, id: string) {
    const provider = await this.get(organizationId, id);
    let found: DiscoveredModel[];
    try {
      found = await this.discover(provider);
    } catch (error) {
      if (!(error instanceof ProviderUnavailableError)) throw error;
      await this.saveHealth(provider, error.message);
      throw new BadGatewayException(error.message);
    }
    await this.dataSource.transaction((manager) =>
      this.saveModels(manager, organizationId, id, found),
    );

    return {
      provider: await this.get(organizationId, id),
      models: await this.listModels(organizationId, id),
    };
  }

  private async discover(provider: Provider) {
    const hosted = this.catalog.hosted(provider.type);
    if (!hosted) return this.ollama.listModels(requireBaseUrl(provider));
    return this.openai.listModels(
      this.catalog.label(provider.type),
      hosted,
      await this.apiKey(provider),
    );
  }

  /** The provider's key in the clear, for calling it. Never send it back. */
  async apiKey({ id, organizationId }: Provider) {
    const row = await this.providers.findOneOrFail({
      where: { id, organizationId },
      select: { id: true, encryptedCredentials: true },
    });
    try {
      return this.cipher.decrypt(
        row.encryptedCredentials ?? '',
        context(organizationId, id),
      );
    } catch {
      throw new ProviderUnavailableError(
        'The stored key could not be read. Replace it.',
      );
    }
  }

  /** Models of a hosted provider, with failures turned into API errors. */
  private async fetchHosted(type: Provider['type'], apiKey: string) {
    try {
      return await this.openai.listModels(
        this.catalog.label(type),
        this.catalog.hosted(type)!,
        apiKey,
      );
    } catch (error) {
      if (error instanceof ProviderKeyRejectedError) {
        throw new BadRequestException(error.message);
      }
      if (error instanceof ProviderUnavailableError) {
        throw new BadGatewayException(error.message);
      }
      throw error;
    }
  }

  private async saveModels(
    manager: EntityManager,
    organizationId: string,
    providerId: string,
    found: DiscoveredModel[],
  ) {
    const seenAt = new Date();
    if (found.length) {
      await manager.getRepository(Model).upsert(
        found.map((model) => ({
          organizationId,
          providerId,
          name: model.name,
          capabilities: model.capabilities,
          contextLength: model.contextLength,
          sizeBytes: model.sizeBytes?.toString() ?? null,
          lastSeenAt: seenAt,
        })),
        ['organizationId', 'providerId', 'name'],
      );
    }
    await manager.getRepository(Provider).update(
      { id: providerId, organizationId },
      {
        healthStatus: 'healthy',
        lastCheckedAt: seenAt,
        lastSyncedAt: seenAt,
        lastError: null,
      },
    );
  }

  /** The provider's label, numbered if already taken. */
  private async freeName(organizationId: string, type: Provider['type']) {
    const taken = new Set(
      (await this.list(organizationId)).map((provider) => provider.name),
    );
    const label = this.catalog.label(type);
    let name = label;
    for (let number = 2; taken.has(name); number++) name = `${label} ${number}`;
    return name;
  }

  private async unique(write: () => Promise<unknown>) {
    try {
      await write();
    } catch (error) {
      if (isDatabaseError(error, UNIQUE_VIOLATION)) {
        throw new ConflictException('A provider with this name already exists');
      }
      throw error;
    }
  }

  private async saveHealth(provider: Provider, error: string | null) {
    await this.providers.update(
      { id: provider.id, organizationId: provider.organizationId },
      {
        healthStatus: error ? 'unhealthy' : 'healthy',
        lastCheckedAt: new Date(),
        lastError: error,
      },
    );
  }
}

const context = (organizationId: string, providerId: string) =>
  `provider:${organizationId}:${providerId}`;

function requireBaseUrl(provider: Provider) {
  if (provider.type !== 'ollama' || !provider.baseUrl) {
    throw new ConflictException('This provider cannot be contacted yet');
  }
  return provider.baseUrl;
}
