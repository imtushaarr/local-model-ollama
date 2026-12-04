import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource, QueryRunner } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { DEFAULT_ORGANIZATION_ID } from '../src/database/default-organization.js';

// Needs a migrated database (npm run db:migrate). Every test is rolled back.
describe('Database schema (e2e)', () => {
  let moduleRef: TestingModule;
  let runner: QueryRunner;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
  });

  afterAll(async () => {
    await moduleRef?.close();
  });

  beforeEach(async () => {
    runner = moduleRef.get(DataSource).createQueryRunner();
    await runner.startTransaction();
  });

  afterEach(async () => {
    await runner.rollbackTransaction();
    await runner.release();
  });

  const insert = async (table: string, values: Record<string, unknown>) => {
    const columns = Object.keys(values);
    const rows: { id: string }[] = await runner.query(
      `INSERT INTO ${table} (${columns.join(', ')})
       VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})
       RETURNING *`,
      Object.values(values),
    );
    return rows[0].id;
  };

  /** One organization's provider, model, customer and key. */
  const tenant = async (organization_id: string) => {
    const tag = randomUUID();
    const provider_id = await insert('providers', {
      organization_id,
      type: 'ollama',
      name: tag,
    });
    const model_id = await insert('models', {
      organization_id,
      provider_id,
      name: 'test-model',
    });
    const customer_id = await insert('customers', {
      organization_id,
      name: tag,
    });
    const api_key_id = await insert('api_keys', {
      organization_id,
      customer_id,
      name: 'test',
      key_prefix: 'exo_test',
      key_hash: tag.replaceAll('-', '').padEnd(64, '0'),
    });
    return {
      organization_id,
      provider_id,
      model_id,
      customer_id,
      api_key_id,
    };
  };

  const otherTenant = async () =>
    tenant(await insert('organizations', { name: 'Other' }));

  const usage = (
    ids: Awaited<ReturnType<typeof tenant>>,
    overrides: Record<string, unknown> = {},
  ) =>
    insert('usage_records', {
      ...ids,
      model_name: 'test-model',
      source: 'gateway',
      status: 'success',
      latency_ms: 5,
      occurred_at: new Date(),
      ...overrides,
    });

  it('stores a complete gateway request', async () => {
    await usage(await tenant(DEFAULT_ORGANIZATION_ID));
  });

  it.each([
    ['provider_id', 'fk_usage_records_provider'],
    ['model_id', 'fk_usage_records_model'],
    ['customer_id', 'fk_usage_records_'],
    ['api_key_id', 'fk_usage_records_api_key'],
  ] as const)(
    'rejects usage with another organization’s %s',
    async (column, constraint) => {
      const mine = await tenant(DEFAULT_ORGANIZATION_ID);
      const theirs = await otherTenant();
      // A foreign provider would also trip the model keys, so test it alone.
      const alone = column === 'provider_id' ? { model_id: null } : {};
      await expect(
        usage(mine, { ...alone, [column]: theirs[column] }),
      ).rejects.toThrow(constraint);
    },
  );

  it('rejects giving a key access to another organization’s model', async () => {
    const mine = await tenant(DEFAULT_ORGANIZATION_ID);
    const theirs = await otherTenant();
    await expect(
      insert('api_key_models', {
        organization_id: mine.organization_id,
        api_key_id: mine.api_key_id,
        model_id: theirs.model_id,
      }),
    ).rejects.toThrow('fk_api_key_models_model');
  });

  it('rejects a gateway request without an API key', async () => {
    const ids = await tenant(DEFAULT_ORGANIZATION_ID);
    await expect(usage(ids, { api_key_id: null })).rejects.toThrow(
      'ck_usage_records_gateway',
    );
  });

  it('rejects the same request twice', async () => {
    const ids = await tenant(DEFAULT_ORGANIZATION_ID);
    await usage(ids, { request_id: 'same' });
    await expect(usage(ids, { request_id: 'same' })).rejects.toThrow(
      'uq_usage_records_dedupe',
    );
  });

  it('rejects a negative credit limit', async () => {
    const { api_key_id } = await tenant(DEFAULT_ORGANIZATION_ID);
    await expect(
      runner.query(`UPDATE api_keys SET credit_limit_usd = -1 WHERE id = $1`, [
        api_key_id,
      ]),
    ).rejects.toThrow('ck_api_keys_limits');
  });

  it.each(['customers', 'providers'])(
    'keeps %s that still have usage',
    async (table) => {
      const ids = await tenant(DEFAULT_ORGANIZATION_ID);
      await usage(ids);
      const id = table === 'customers' ? ids.customer_id : ids.provider_id;
      await expect(
        runner.query(`DELETE FROM ${table} WHERE id = $1`, [id]),
      ).rejects.toThrow('fk_usage_records_');
    },
  );

  it('removes everything an organization owns, and nothing else', async () => {
    const kept = await tenant(DEFAULT_ORGANIZATION_ID);
    const removed = await otherTenant();
    await usage(kept);
    await usage(removed);
    await runner.query(`DELETE FROM organizations WHERE id = $1`, [
      removed.organization_id,
    ]);
    const rows: { organization_id: string }[] = await runner.query(
      `SELECT organization_id FROM usage_records WHERE organization_id IN ($1, $2)`,
      [kept.organization_id, removed.organization_id],
    );
    expect(rows).toEqual([{ organization_id: kept.organization_id }]);
  });

  it('rejects a budget alert without a threshold', async () => {
    await expect(
      insert('alerts', {
        organization_id: DEFAULT_ORGANIZATION_ID,
        name: 'x',
        type: 'budget',
        period: 'daily',
      }),
    ).rejects.toThrow('ck_alerts_budget_threshold');
  });
});
