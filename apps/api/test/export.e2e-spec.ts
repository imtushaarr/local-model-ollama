import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { signedIn } from './signed-in.js';

// Needs a migrated database. It works in organizations of its own and removes
// them afterwards.
describe('CSV export (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  const mine = randomUUID();
  const theirs = randomUUID();
  const provider = randomUUID();
  const acme = randomUUID();
  const other = randomUUID();
  const series = randomUUID();
  let me: Awaited<ReturnType<typeof signedIn>>;
  let them: Awaited<ReturnType<typeof signedIn>>;

  const range = 'from=2026-03-01&to=2026-03-31&timezone=Asia/Kolkata';

  async function download(query: string, account = me) {
    const response = await account
      .http()
      .get(`/api/dashboard/export?${query}`)
      .expect(200);
    const lines = response.text.replace(/^﻿/, '').trimEnd().split('\r\n');
    return { response, header: lines[0], lines: lines.slice(1) };
  }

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
        `INSERT INTO organizations (id, name) VALUES ($1, 'Export test')`,
        [id],
      );
    }
    me = await signedIn(app, mine);
    them = await signedIn(app, theirs);
    await db.query(
      `INSERT INTO providers (id, organization_id, type, name) VALUES ($1, $2, 'ollama', 'Local')`,
      [provider, mine],
    );
    for (const [id, name] of [
      [acme, '=Acme, Inc'],
      [other, 'Other'],
    ]) {
      await db.query(
        `INSERT INTO customers (id, organization_id, name, type) VALUES ($1, $2, $3, 'project')`,
        [id, mine, name],
      );
    }
    const otherKey = randomUUID();
    const replacement = randomUUID();
    for (const [id, customer, name, line, age] of [
      [series, acme, 'Old', series, '2 days'],
      [replacement, acme, 'New', series, '1 day'],
      [otherKey, other, 'Theirs', otherKey, '1 day'],
    ]) {
      await db.query(
        `INSERT INTO api_keys (id, organization_id, customer_id, name, key_prefix, key_hash, series_id, created_at)
         VALUES ($1, $2, $3, $4, 'exo_test', $5, $6, now() - $7::interval)`,
        [id, mine, customer, name, randomUUID(), line, age],
      );
    }
    for (const [key, customer, at, cost] of [
      // 00:30 on 1 March in India, still February in UTC.
      [series, acme, '2026-02-28T19:00:00Z', '0.10000000'],
      [replacement, acme, '2026-03-31T18:00:00Z', '0.20000000'],
      // 1 April in India.
      [replacement, acme, '2026-03-31T19:00:00Z', '5'],
      [otherKey, other, '2026-03-15T10:00:00Z', '0.40000000'],
    ]) {
      await db.query(
        `INSERT INTO usage_records (organization_id, provider_id, customer_id, api_key_id, model_name,
           source, status, latency_ms, request_id, occurred_at, input_tokens, output_tokens, cost_usd)
         VALUES ($1, $2, $3, $4, 'alpha', 'gateway', 'success', 5, $5, $6, 10, 20, $7)`,
        [mine, provider, customer, key, randomUUID(), at, cost],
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

  it('totals each customer, key and model over local days', async () => {
    const { response, header, lines } = await download(range);
    expect(response.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="exorai-summary-2026-03-01-to-2026-03-31.csv"',
    );
    expect(response.headers['x-row-count']).toBe('2');
    expect(header).toMatch(/^from,to,customer,.*,cost_usd$/);
    expect(lines).toEqual([
      // A regenerated key is one line, under its newest name.
      `2026-03-01,2026-03-31,"'=Acme, Inc",,New,Local,alpha,2,0,20,40,0.30000000`,
      '2026-03-01,2026-03-31,Other,,Theirs,Local,alpha,1,0,10,20,0.40000000',
    ]);
  });

  it('lists requests, narrowed to a customer or a key', async () => {
    const all = await download(`${range}&contents=requests`);
    expect(all.header).toMatch(/^time \(Asia\/Kolkata\),request_id,/);
    expect(all.lines).toHaveLength(3);
    expect(all.lines[0]).toMatch(/^2026-03-01 00:30:00,/);

    const customer = await download(
      `${range}&contents=requests&customerId=${other}`,
    );
    expect(customer.lines).toHaveLength(1);
    const key = await download(
      `${range}&contents=requests&keySeriesId=${series}`,
    );
    expect(key.lines).toHaveLength(2);
  });

  it('gives another organization nothing', async () => {
    for (const filter of [
      '',
      `&customerId=${acme}`,
      `&keySeriesId=${series}`,
    ]) {
      const { lines } = await download(
        `${range}&contents=requests${filter}`,
        them,
      );
      expect(lines).toEqual([]);
    }
  });

  it('reports the same totals as data, adding up exactly', async () => {
    const { body } = await me
      .http()
      .get(`/api/dashboard/report?${range}`)
      .expect(200);
    expect(body).toMatchObject({
      organization: 'Export test',
      customer: null,
      totals: {
        requests: 3,
        failed: 0,
        inputTokens: 30,
        outputTokens: 60,
        costUsd: '0.70000000',
      },
    });
    const one = await me
      .http()
      .get(
        `/api/dashboard/report?${range}&customerId=${other}&keySeriesId=${series}`,
      )
      .expect(200);
    expect(one.body).toMatchObject({
      customer: 'Other',
      apiKey: 'New',
      lines: [],
    });
    // Another organization's customer or key is not even named.
    await them
      .http()
      .get(`/api/dashboard/report?${range}&customerId=${acme}`)
      .expect(404);
    await them
      .http()
      .get(`/api/dashboard/report?${range}&keySeriesId=${series}`)
      .expect(404);
    await me
      .http()
      .get(`/api/dashboard/report?${range}&contents=summary`)
      .expect(400);
  });

  it('needs a login and a sensible range', async () => {
    await request(app.getHttpServer())
      .get(`/api/dashboard/export?${range}`)
      .expect(401);
    const bad = (query: string) =>
      me.http().get(`/api/dashboard/export?${query}`).expect(400);
    await bad('from=2026-03-02&to=2026-03-01');
    await bad('from=2026-02-30&to=2026-03-01');
    await bad("from=2026-03-01'&to=2026-03-01");
    await bad('to=2026-03-01');
    await bad(`${range}&customerId=nope`);
  });
});
