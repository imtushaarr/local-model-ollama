import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { signedIn } from './signed-in.js';

interface Advice {
  requests: number;
  potentialSavingUsd: string;
  switches: { keyName: string; suggested: { name: string } }[];
}

// Needs a migrated database. It works in organizations of its own and removes
// them afterwards.
describe('Optimization (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  const mine = randomUUID();
  const theirs = randomUUID();
  let me: Awaited<ReturnType<typeof signedIn>>;
  let them: Awaited<ReturnType<typeof signedIn>>;

  const advice = async (account: typeof me) =>
    (await account.http().get('/api/optimization').expect(200)).body as Advice;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    for (const id of [mine, theirs]) {
      await db.query(
        `INSERT INTO organizations (id, name) VALUES ($1, 'Optimization test')`,
        [id],
      );
    }
    me = await signedIn(app, mine);
    them = await signedIn(app, theirs);

    const [provider, customer, apiKey, big, small] = Array.from(
      { length: 5 },
      () => randomUUID(),
    );
    await db.query(
      `INSERT INTO providers (id, organization_id, type, name, last_synced_at) VALUES ($1, $2, 'openai', 'Hosted', '2026-01-01T00:00:00Z')`,
      [provider, mine],
    );
    for (const [id, name, price] of [
      [big, 'big', 10],
      [small, 'small', 1],
    ]) {
      await db.query(
        `INSERT INTO models (id, organization_id, provider_id, name, enabled, last_seen_at,
           input_price_per_million_usd, output_price_per_million_usd)
         VALUES ($1, $2, $3, $4, true, '2026-01-01T00:00:00Z', $5, $5)`,
        [id, mine, provider, name, price],
      );
    }
    await db.query(
      `INSERT INTO customers (id, organization_id, name, type) VALUES ($1, $2, 'Acme', 'project')`,
      [customer, mine],
    );
    await db.query(
      `INSERT INTO api_keys (id, organization_id, customer_id, name, key_prefix, key_hash, series_id)
       VALUES ($1, $2, $3, 'Production', 'exo_test', $4, $1)`,
      [apiKey, mine, customer, randomUUID()],
    );
    for (const [status, ago] of [
      ['success', '1 day'],
      ['error', '1 day'],
      ['success', '45 days'],
    ]) {
      await db.query(
        `INSERT INTO usage_records (organization_id, provider_id, model_id, customer_id, api_key_id,
           model_name, source, status, latency_ms, request_id, occurred_at, input_tokens, output_tokens)
         VALUES ($1, $2, $3, $4, $5, 'big', 'gateway', $6, 100, $7, now() - $8::interval, 500000, 500000)`,
        [mine, provider, big, customer, apiKey, status, randomUUID(), ago],
      );
    }
  });

  afterAll(async () => {
    if (db?.isInitialized) {
      for (const table of [
        'usage_records',
        'api_keys',
        'customers',
        'models',
        'providers',
      ]) {
        await db.query(`DELETE FROM ${table} WHERE organization_id = ANY($1)`, [
          [mine, theirs],
        ]);
      }
      await db.query(`DELETE FROM organizations WHERE id = ANY($1)`, [
        [mine, theirs],
      ]);
    }
    await app?.close();
  });

  it('suggests a cheaper model from successful requests of the last 30 days', async () => {
    const found = await advice(me);
    expect(found.requests).toBe(1);
    expect(found.potentialSavingUsd).toBe('9.00000000');
    expect(found.switches).toEqual([
      expect.objectContaining({ keyName: 'Production' }),
    ]);
    expect(found.switches[0].suggested.name).toBe('small');
  });

  it('keeps advice within its organization', async () => {
    expect(await advice(them)).toMatchObject({
      requests: 0,
      switches: [],
      models: [],
    });
  });
});
