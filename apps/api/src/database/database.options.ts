import type { DataSourceOptions } from 'typeorm';
import { Alert } from './entities/alert.entity.js';
import { ApiKeyModel } from './entities/api-key-model.entity.js';
import { ApiKey } from './entities/api-key.entity.js';
import { Customer } from './entities/customer.entity.js';
import { Model } from './entities/model.entity.js';
import { Organization } from './entities/organization.entity.js';
import { Provider } from './entities/provider.entity.js';
import { Session } from './entities/session.entity.js';
import { UsageRecord } from './entities/usage-record.entity.js';
import { User } from './entities/user.entity.js';

/** Shared by the running app and the migration command line. */
export const databaseOptions = (url: string) =>
  ({
    type: 'postgres',
    url,
    entities: [
      Organization,
      Provider,
      Model,
      Customer,
      ApiKey,
      ApiKeyModel,
      UsageRecord,
      Alert,
      User,
      Session,
    ],
    migrations: [`${import.meta.dirname}/migrations/*.js`],
    // Schema changes go through migrations, never auto-sync.
    synchronize: false,
    // UUIDs default to gen_random_uuid(), built in since PostgreSQL 13.
    uuidExtension: 'pgcrypto',
    installExtensions: false,
  }) satisfies DataSourceOptions;
