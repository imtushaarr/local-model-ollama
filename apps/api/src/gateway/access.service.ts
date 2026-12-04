import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { hashApiKey } from '../api-keys/api-key.secret.js';
import { ApiKeyModel } from '../database/entities/api-key-model.entity.js';
import { ApiKey } from '../database/entities/api-key.entity.js';
import { Customer } from '../database/entities/customer.entity.js';
import { Model } from '../database/entities/model.entity.js';
import { Provider } from '../database/entities/provider.entity.js';
import { GatewayError } from './gateway.error.js';

/** A model a key may call, with the name the caller uses for it. */
export interface Allowed {
  id: string;
  model: Model;
  provider: Provider;
  grant: ApiKeyModel;
}

/** Works out who is calling and what they may reach. */
@Injectable()
export class AccessService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** The organization is taken from the key, never from the request. */
  async authenticate(authorization: string | undefined) {
    const secret = /^Bearer\s+(\S+)$/i.exec(authorization ?? '')?.[1];
    const key = secret
      ? await this.dataSource.manager.findOneBy(ApiKey, {
          keyHash: hashApiKey(secret),
        })
      : null;
    if (!key) {
      throw new GatewayError(401, 'invalid_api_key', 'Invalid API key');
    }
    if (key.revokedAt) {
      throw new GatewayError(
        401,
        'invalid_api_key',
        'This key has been revoked',
      );
    }
    if (key.expiresAt && key.expiresAt <= new Date()) {
      throw new GatewayError(401, 'invalid_api_key', 'This key has expired');
    }
    const owner = await this.dataSource.manager.findOneByOrFail(Customer, {
      id: key.customerId,
      organizationId: key.organizationId,
    });
    if (!key.enabled) {
      throw new GatewayError(403, 'key_paused', 'This key is paused');
    }
    if (!owner.enabled) {
      throw new GatewayError(403, 'key_paused', 'This account is disabled');
    }
    return key;
  }

  /**
   * Allowed models that are still selected. A name held by two connections is
   * offered as `connection/name`.
   */
  async allowed({ id, organizationId }: ApiKey): Promise<Allowed[]> {
    const { manager } = this.dataSource;
    const grants = await manager.findBy(ApiKeyModel, {
      apiKeyId: id,
      organizationId,
    });
    if (!grants.length) return [];
    const models = await manager.findBy(Model, {
      organizationId,
      enabled: true,
      id: In(grants.map((grant) => grant.modelId)),
    });
    if (!models.length) return [];
    const providers = await manager.findBy(Provider, {
      organizationId,
      enabled: true,
      id: In(models.map((model) => model.providerId)),
    });
    const usable = models.flatMap((model) => {
      const provider = providers.find((found) => found.id === model.providerId);
      const grant = grants.find((found) => found.modelId === model.id)!;
      return provider ? [{ model, provider, grant }] : [];
    });
    return usable
      .map((entry) => {
        const shared = usable.filter(
          (other) => other.model.name === entry.model.name,
        );
        const { name } = entry.model;
        return {
          ...entry,
          id: shared.length > 1 ? `${entry.provider.name}/${name}` : name,
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  async resolve(key: ApiKey, requested: string) {
    const allowed = await this.allowed(key);
    const found =
      allowed.find((entry) => entry.id === requested) ??
      allowed.find((entry) => entry.id === `${requested}:latest`);
    if (!found) {
      throw new GatewayError(
        404,
        'model_not_found',
        `This key has no model called “${requested.slice(0, 200)}”`,
      );
    }
    return found;
  }
}
