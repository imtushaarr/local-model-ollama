import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DashboardService } from '../src/dashboard/dashboard.service.js';
import { signedIn } from './signed-in.js';

// Needs a migrated database. It works in organizations of its own, so that
// real usage does not affect the figures, and removes them afterwards.
describe('Dashboard (e2e)', () => {
  let app: NestExpressApplication;
  let account: Awaited<ReturnType<typeof signedIn>>;
  let db: DataSource;
  let dashboard: DashboardService;
  const organization = randomUUID();
  const empty = randomUUID();
  const ids = {
    provider: randomUUID(),
    customer: randomUUID(),
    first: randomUUID(),
    second: randomUUID(),
  };

  const record = (
    apiKey: string,
    ago: string,
    status: string,
    input: number,
    output: number,
    cost: string,
  ) =>
    db.query(
      `INSERT INTO usage_records (organization_id, provider_id, customer_id, api_key_id,
         model_name, source, status, latency_ms, request_id, occurred_at,
         input_tokens, output_tokens, cost_usd)
       VALUES ($1, $2, $3, $4, 'alpha', 'gateway', $5, $6, $7, now() - $8::interval, $9, $10, $11)`,
      [
        organization,
        ids.provider,
        ids.customer,
        apiKey,
        status,
        status === 'success' ? 200 : 900,
        randomUUID(),
        ago,
        input,
        output,
        cost,
      ],
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    account = await signedIn(app);
    db = app.get(DataSource);
    dashboard = app.get(DashboardService);

    for (const id of [organization, empty]) {
      await db.query(
        `INSERT INTO organizations (id, name) VALUES ($1, 'Dashboard test')`,
        [id],
      );
    }
    await db.query(
      `INSERT INTO providers (id, organization_id, type, name) VALUES ($1, $2, 'ollama', 'Test')`,
      [ids.provider, organization],
    );
    await db.query(
      `INSERT INTO customers (id, organization_id, name, type) VALUES ($1, $2, 'Acme', 'project')`,
      [ids.customer, organization],
    );
    // A key and the key that replaced it.
    for (const [id, name, age] of [
      [ids.first, 'Old name', '2 days'],
      [ids.second, 'New name', '1 hour'],
    ]) {
      await db.query(
        `INSERT INTO api_keys (id, organization_id, customer_id, name, key_prefix, key_hash, series_id, created_at)
         VALUES ($1, $2, $3, $4, 'exo_test', $5, $6, now() - $7::interval)`,
        [id, organization, ids.customer, name, randomUUID(), ids.first, age],
      );
    }
    await record(ids.first, '3 days', 'success', 10, 20, '0.50000000');
    await record(ids.second, '1 second', 'success', 30, 40, '0.25000000');
    await record(ids.second, '2 seconds', 'timeout', 5, 0, '0');
    await record(ids.second, '45 days', 'success', 1000, 1000, '9');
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
          [organization, empty],
        ]);
      }
      await db.query(`DELETE FROM organizations WHERE id = ANY($1)`, [
        [organization, empty],
      ]);
    }
    await account?.remove();
    await app?.close();
  });

  it('adds up the range, one row for every day', async () => {
    const result = await dashboard.get(organization, {
      days: 30,
      timezone: 'Asia/Kolkata',
    });
    expect(result.totals).toEqual({
      requests: 3,
      failed: 1,
      inputTokens: '45',
      outputTokens: '60',
      costUsd: '0.75000000',
      averageLatencyMs: 200,
    });
    expect(result.daily).toHaveLength(30);
    expect(result.daily.reduce((sum, day) => sum + day.requests, 0)).toBe(3);
    expect(result.daily.at(-4)?.requests).toBe(1);
    expect(result.recent.map((entry) => entry.status)).toEqual([
      'success',
      'timeout',
      'success',
    ]);
    const longer = await dashboard.get(organization, {
      days: 90,
      timezone: 'UTC',
    });
    expect(longer.totals.requests).toBe(4);
  });

  it('counts a regenerated key once, under its newest name', async () => {
    const result = await dashboard.get(organization, {
      days: 30,
      timezone: 'UTC',
    });
    expect(result.byKey).toEqual([
      expect.objectContaining({
        name: 'New name',
        detail: 'Acme',
        requests: 3,
      }),
    ]);
    expect(result.byCustomer).toEqual([
      expect.objectContaining({ name: 'Acme', costUsd: '0.75000000' }),
    ]);
    expect(result.byModel).toEqual([
      expect.objectContaining({ name: 'alpha', detail: 'Test', failed: 1 }),
    ]);
  });

  it('never shows another organization its usage', async () => {
    const result = await dashboard.get(empty, { days: 90, timezone: 'UTC' });
    expect(result.totals).toMatchObject({ requests: 0, costUsd: '0.00000000' });
    expect(result.month.forecastUsd).toBe('0.00000000');
    expect(result.byModel).toEqual([]);
    expect(result.recent).toEqual([]);
  });

  it('covers chosen dates, both included', async () => {
    const all = await dashboard.get(organization, {
      days: 90,
      timezone: 'UTC',
    });
    const used = all.daily.filter((day) => day.requests > 0);
    const [oldest, newest] = [used[0], used.at(-1)!];
    const one = await dashboard.get(organization, {
      from: oldest.date,
      to: oldest.date,
      timezone: 'UTC',
    });
    expect(one).toMatchObject({ days: 1, from: oldest.date, to: oldest.date });
    expect(one.daily).toEqual([oldest]);
    expect(one.totals.requests).toBe(oldest.requests);
    expect(one.recent).toHaveLength(oldest.requests);
    const both = await dashboard.get(organization, {
      from: oldest.date,
      to: newest.date,
      timezone: 'UTC',
    });
    expect(both.totals).toEqual(all.totals);
    expect(both.daily.at(-1)).toEqual(newest);
  });

  it('validates the range and time zone', async () => {
    const get = (query: string) => account.http().get(`/api/dashboard${query}`);
    const { body } = await get('?days=7&timezone=Asia/Kolkata').expect(200);
    expect((body as { daily: unknown[] }).daily).toHaveLength(7);
    await get('?from=2026-01-01&to=2026-12-31').expect(200);
    await get('?from=2026-01-01').expect(400);
    await get('?from=2026-02-01&to=2026-01-01').expect(400);
    await get('?from=2024-01-01&to=2026-01-01').expect(400);
    await get('?from=2026-02-30&to=2026-03-01').expect(400);
    await get('?days=7&from=2026-01-01&to=2026-01-02').expect(400);
    await get('?days=8').expect(400);
    await get('?timezone=Nowhere/City').expect(400);
    await get('?timezone=%2B05:30').expect(400);
    await get('?organizationId=other').expect(400);
  });
});
