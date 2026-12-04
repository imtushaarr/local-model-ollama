import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import {
  isDatabaseError,
  UNIQUE_VIOLATION,
} from '../common/database-errors.js';
import { ApiKeyModel } from '../database/entities/api-key-model.entity.js';
import { ApiKey } from '../database/entities/api-key.entity.js';
import { Customer } from '../database/entities/customer.entity.js';
import { Model } from '../database/entities/model.entity.js';
import { generateApiKey } from './api-key.secret.js';
import { NO_USAGE, usageBySeries } from './spending.js';
import type {
  AllowedModel,
  CreateApiKey,
  UpdateApiKey,
} from './api-key.schemas.js';

/** What a replacement key takes over from the one it replaces. */
type Terms = Pick<
  ApiKey,
  | 'customerId'
  | 'name'
  | 'enabled'
  | 'settings'
  | 'creditLimitUsd'
  | 'requestsPerMinute'
  | 'expiresAt'
> & { seriesId?: string };

/**
 * Only a key's hash is stored. The key itself is returned once, by create and
 * regenerate, and cannot be read again.
 */
@Injectable()
export class ApiKeysService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async list(organizationId: string) {
    const { manager } = this.dataSource;
    const keys = await manager.find(ApiKey, {
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
    return views(manager, organizationId, keys);
  }

  async create(organizationId: string, input: CreateApiKey) {
    const { customer, customerId, models, ...terms } = input;
    try {
      return await this.dataSource.transaction(async (manager) => {
        // A new customer is saved only if its key is too.
        const owner = customer
          ? await manager.save(
              manager.create(Customer, { ...customer, organizationId }),
            )
          : await findCustomer(manager, organizationId, customerId!);
        await requireAssignable(manager, organizationId, ids(models));
        return issue(
          manager,
          organizationId,
          { ...terms, customerId: owner.id, enabled: true },
          models,
        );
      });
    } catch (error) {
      if (isDatabaseError(error, UNIQUE_VIOLATION)) {
        throw new ConflictException(
          'Another customer already uses that name or external ID',
        );
      }
      throw error;
    }
  }

  update(organizationId: string, id: string, changes: UpdateApiKey) {
    const { models, ...terms } = changes;
    return this.dataSource.transaction(async (manager) => {
      const key = await lockUnrevoked(manager, organizationId, id);
      if (Object.keys(terms).length) {
        await manager.update(ApiKey, { id, organizationId }, terms);
      }
      if (models) {
        const current = ids(await allowedModels(manager, key));
        // Models already allowed may stay, even if deselected since.
        await requireAssignable(
          manager,
          organizationId,
          ids(models).filter((modelId) => !current.includes(modelId)),
        );
        await manager.delete(ApiKeyModel, { apiKeyId: id, organizationId });
        await allow(manager, key, models);
      }
      return read(manager, organizationId, id);
    });
  }

  /** Stops the key working, for good. The row stays for its history. */
  revoke(organizationId: string, id: string) {
    return this.dataSource.transaction(async (manager) => {
      await lockUnrevoked(manager, organizationId, id);
      await markRevoked(manager, organizationId, id);
      return read(manager, organizationId, id);
    });
  }

  /**
   * Replaces a key: the old one is revoked at once and a new one takes over its
   * terms, allowed models and spending. Past requests stay with the old key.
   */
  regenerate(organizationId: string, id: string) {
    return this.dataSource.transaction(async (manager) => {
      const old = await lockUnrevoked(manager, organizationId, id);
      if (isExpired(old)) {
        throw new ConflictException('This key has expired. Extend it first.');
      }
      const models = await allowedModels(manager, old);
      await markRevoked(manager, organizationId, id);
      return issue(
        manager,
        organizationId,
        {
          customerId: old.customerId,
          name: old.name,
          enabled: old.enabled,
          settings: old.settings,
          creditLimitUsd: old.creditLimitUsd,
          requestsPerMinute: old.requestsPerMinute,
          expiresAt: old.expiresAt,
          seriesId: old.seriesId,
        },
        models,
      );
    });
  }
}

const ids = (models: { modelId: string }[]) =>
  models.map((entry) => entry.modelId);

async function issue(
  manager: EntityManager,
  organizationId: string,
  terms: Terms,
  models: AllowedModel[],
) {
  const { secret, keyPrefix, keyHash } = generateApiKey();
  const key = await manager.save(
    manager.create(ApiKey, { ...terms, organizationId, keyPrefix, keyHash }),
  );
  await allow(manager, key, models);
  // Read back, so that the hash is not part of the response.
  return Object.assign(await read(manager, organizationId, key.id), {
    key: secret,
  });
}

async function findCustomer(
  manager: EntityManager,
  organizationId: string,
  id: string,
) {
  const customer = await manager.findOneBy(Customer, { id, organizationId });
  if (!customer) throw new NotFoundException('Customer not found');
  return customer;
}

/** Locked, so that two requests cannot both replace the same key. */
async function lockUnrevoked(
  manager: EntityManager,
  organizationId: string,
  id: string,
) {
  const key = await manager.findOne(ApiKey, {
    where: { id, organizationId },
    lock: { mode: 'pessimistic_write' },
  });
  if (!key) throw new NotFoundException('API key not found');
  if (key.revokedAt) throw new ConflictException('This key has been revoked');
  return key;
}

const markRevoked = (
  manager: EntityManager,
  organizationId: string,
  id: string,
) => manager.update(ApiKey, { id, organizationId }, { revokedAt: new Date() });

/** Only the organization's selected models can be newly allowed. */
async function requireAssignable(
  manager: EntityManager,
  organizationId: string,
  modelIds: string[],
) {
  if (modelIds.length === 0) return;
  const found = await manager.findBy(Model, {
    id: In(modelIds),
    organizationId,
  });
  if (found.length !== modelIds.length) {
    throw new BadRequestException('Unknown model');
  }
  const disabled = found.find((model) => !model.enabled);
  if (disabled) {
    throw new ConflictException(
      `Select ${disabled.name} in Integrations before allowing it`,
    );
  }
}

async function allowedModels(
  manager: EntityManager,
  key: ApiKey,
): Promise<AllowedModel[]> {
  const rows = await manager.findBy(ApiKeyModel, {
    apiKeyId: key.id,
    organizationId: key.organizationId,
  });
  return rows.map(toAllowed);
}

const toAllowed = (row: ApiKeyModel): AllowedModel => ({
  modelId: row.modelId,
  inputPricePerMillionUsd: row.inputPricePerMillionUsd,
  outputPricePerMillionUsd: row.outputPricePerMillionUsd,
});

async function allow(
  manager: EntityManager,
  key: ApiKey,
  models: AllowedModel[],
) {
  if (models.length === 0) return;
  await manager.insert(
    ApiKeyModel,
    models.map((entry) => ({
      ...entry,
      apiKeyId: key.id,
      organizationId: key.organizationId,
    })),
  );
}

async function read(
  manager: EntityManager,
  organizationId: string,
  id: string,
) {
  const key = await manager.findOneByOrFail(ApiKey, { id, organizationId });
  const [view] = await views(manager, organizationId, [key]);
  return view;
}

/** Keys with their owner, allowed models, spending and current status. */
async function views(
  manager: EntityManager,
  organizationId: string,
  keys: ApiKey[],
) {
  if (keys.length === 0) return [];
  const rows = await manager.findBy(ApiKeyModel, {
    organizationId,
    apiKeyId: In(keys.map((key) => key.id)),
  });
  const customers = await manager.findBy(Customer, {
    organizationId,
    id: In(keys.map((key) => key.customerId)),
  });
  const usage = await usageBySeries(
    manager,
    organizationId,
    keys.map((key) => key.seriesId),
  );
  return keys.map((key) => {
    const owner = customers.find((customer) => customer.id === key.customerId)!;
    const totals = usage.get(key.seriesId) ?? NO_USAGE;
    return Object.assign(key, totals, {
      customer: owner,
      models: rows.filter((row) => row.apiKeyId === key.id).map(toAllowed),
      status: statusOf(key, owner, totals.spentUsd),
    });
  });
}

const isExpired = (key: ApiKey) =>
  key.expiresAt !== null && key.expiresAt <= new Date();

/** Why a key would be refused, most lasting reason first. */
function statusOf(key: ApiKey, owner: Customer, spentUsd: string) {
  if (key.revokedAt) return 'revoked';
  if (isExpired(key)) return 'expired';
  if (!key.enabled) return 'paused';
  if (!owner.enabled) return 'customer_disabled';
  if (
    key.creditLimitUsd !== null &&
    Number(spentUsd) >= Number(key.creditLimitUsd)
  ) {
    return 'out_of_credit';
  }
  return 'active';
}
