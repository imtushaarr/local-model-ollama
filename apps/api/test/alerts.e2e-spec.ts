import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { signedIn } from './signed-in.js';

interface Overview {
  warnings: { kind: string; severity: string; name: string }[];
  budgets: { id: string; spentUsd: string; status: string }[];
}

// Needs a migrated database. It works in organizations of its own and removes
// them afterwards.
describe('Alerts (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  const mine = randomUUID();
  const theirs = randomUUID();
  let me: Awaited<ReturnType<typeof signedIn>>;
  let them: Awaited<ReturnType<typeof signedIn>>;

  const overview = async (account = me) =>
    (await account.http().get('/api/alerts?timezone=Asia/Kolkata').expect(200))
      .body as Overview;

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
        `INSERT INTO organizations (id, name) VALUES ($1, 'Alerts test')`,
        [id],
      );
    }
    me = await signedIn(app, mine);
    them = await signedIn(app, theirs);

    const provider = randomUUID();
    const customer = randomUUID();
    const apiKey = randomUUID();
    await db.query(
      `INSERT INTO providers (id, organization_id, type, name) VALUES ($1, $2, 'ollama', 'Test')`,
      [provider, mine],
    );
    await db.query(
      `INSERT INTO customers (id, organization_id, name, type) VALUES ($1, $2, 'Acme', 'project')`,
      [customer, mine],
    );
    await db.query(
      `INSERT INTO api_keys (id, organization_id, customer_id, name, key_prefix, key_hash, series_id, credit_limit_usd)
       VALUES ($1, $2, $3, 'Busy', 'exo_test', $4, $1, 10)`,
      [apiKey, mine, customer, randomUUID()],
    );
    for (const [status, cost, ago] of [
      ['success', 9, '1 second'],
      ['error', 0, '2 seconds'],
      ['error', 0, '3 seconds'],
      ['timeout', 0, '4 seconds'],
      // Too long ago to count against this month.
      ['success', 0.5, '40 days'],
    ]) {
      await db.query(
        `INSERT INTO usage_records (organization_id, provider_id, customer_id, api_key_id, model_name,
           source, status, latency_ms, request_id, occurred_at, cost_usd)
         VALUES ($1, $2, $3, $4, 'alpha', 'gateway', $5, 1, $6, now() - $7::interval, $8)`,
        [mine, provider, customer, apiKey, status, randomUUID(), ago, cost],
      );
    }
  });

  afterAll(async () => {
    if (db?.isInitialized) {
      for (const table of [
        'usage_records',
        'api_keys',
        'customers',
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

  it('warns about a key running out and failing, unprompted', async () => {
    const { warnings } = await overview();
    expect(warnings.map((w) => [w.kind, w.severity, w.name])).toEqual([
      ['failures', 'critical', 'Busy'],
      ['credit', 'warning', 'Busy'],
    ]);
  });

  it('creates, follows, pauses and removes a budget', async () => {
    const budget = { name: 'Monthly', period: 'monthly', thresholdUsd: '5' };
    const { body } = await me
      .http()
      .post('/api/alerts/budgets')
      .send(budget)
      .expect(201);
    const { id } = body as { id: string };

    let state = await overview();
    expect(state.budgets).toEqual([
      expect.objectContaining({ spentUsd: '9.00000000', status: 'exceeded' }),
    ]);
    expect(state.warnings.map((w) => w.kind)).toContain('budget');

    await me
      .http()
      .patch(`/api/alerts/budgets/${id}`)
      .send({ enabled: false })
      .expect(200);
    state = await overview();
    expect(state.warnings.map((w) => w.kind)).not.toContain('budget');

    await me.http().delete(`/api/alerts/budgets/${id}`).send({}).expect(204);
    expect((await overview()).budgets).toEqual([]);
  });

  it('keeps budgets and warnings within their organization', async () => {
    const { body } = await me
      .http()
      .post('/api/alerts/budgets')
      .send({ name: 'Mine', period: 'daily', thresholdUsd: '1' })
      .expect(201);
    const { id } = body as { id: string };
    expect(await overview(them)).toEqual({ warnings: [], budgets: [] });
    await them
      .http()
      .patch(`/api/alerts/budgets/${id}`)
      .send({ enabled: false })
      .expect(404);
    await them.http().delete(`/api/alerts/budgets/${id}`).send({}).expect(404);
  });

  it('validates budgets', async () => {
    const create = (changes: object) =>
      me
        .http()
        .post('/api/alerts/budgets')
        .send({ name: 'x', period: 'daily', thresholdUsd: '1', ...changes });
    await create({ thresholdUsd: '0' }).expect(400);
    await create({ thresholdUsd: '-1' }).expect(400);
    await create({ period: 'yearly' }).expect(400);
    await create({ organizationId: theirs }).expect(400);
  });
});
