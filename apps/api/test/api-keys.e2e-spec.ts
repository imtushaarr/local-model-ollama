import { createHash, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { fakeOllama } from './fake-ollama.js';
import { signedIn } from './signed-in.js';

interface Key {
  id: string;
  key?: string;
  keyPrefix: string;
  status: string;
  spentUsd: string;
  creditLimitUsd: string | null;
  customerId: string;
  customer: { name: string; audience: string };
  models: { modelId: string }[];
}

// Needs a migrated database. Everything created here is removed afterwards.
describe('Customers and API keys (e2e)', () => {
  let app: INestApplication<App>;
  let account: Awaited<ReturnType<typeof signedIn>>;
  let db: DataSource;
  let ollama: Awaited<ReturnType<typeof fakeOllama>>;
  let providerId: string;
  let customerId: string;
  let enabled: string;
  let disabled: string;

  beforeAll(async () => {
    ollama = await fakeOllama(['alpha:1b', 'beta:1b']);
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    account = await signedIn(app);
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await account?.remove();
    await app?.close();
    await ollama?.close();
  });

  const http = () => account.http();
  const post = (path: string, body: object = {}, status = 201) =>
    http().post(`/api${path}`).send(body).expect(status);
  const patch = (path: string, body: object, status = 200) =>
    http().patch(`/api${path}`).send(body).expect(status);
  const remove = (path: string, status: number) =>
    http()
      .delete(`/api${path}`)
      .set('content-type', 'application/json')
      .expect(status);
  const id = (response: request.Response) => (response.body as Key).id;

  beforeEach(async () => {
    const provider = await post('/providers', {
      type: 'ollama',
      name: randomUUID(),
      baseUrl: ollama.url,
    });
    providerId = id(provider);
    const synced = await post(`/providers/${providerId}/sync`, {}, 200);
    const { models } = synced.body as { models: { id: string }[] };
    [enabled, disabled] = models.map((model) => model.id);
    await patch(`/models/${enabled}`, { enabled: true });
    customerId = id(await post('/customers', { name: randomUUID() }));
  });

  afterEach(async () => {
    await db.query(`DELETE FROM usage_records WHERE provider_id = $1`, [
      providerId,
    ]);
    await db.query(`DELETE FROM customers WHERE id = $1`, [customerId]);
    await db.query(`DELETE FROM providers WHERE id = $1`, [providerId]);
  });

  const allow = (modelId: string, extra: object = {}) => ({
    modelId,
    ...extra,
  });
  const issue = async (body: object = {}) =>
    (await post('/api-keys', { name: 'Production', customerId, ...body }))
      .body as Key;
  /** This customer's keys, newest first. */
  const list = async () =>
    ((await http().get('/api/api-keys').expect(200)).body as Key[]).filter(
      (key) => key.customerId === customerId,
    );
  const stored = async (keyId: string) => {
    const rows: Record<string, unknown>[] = await db.query(
      `SELECT * FROM api_keys WHERE id = $1`,
      [keyId],
    );
    return rows[0];
  };
  const spend = (keyId: string, costUsd: number) =>
    db.query(
      `INSERT INTO usage_records (organization_id, provider_id, customer_id, api_key_id, model_name, source, status, latency_ms, occurred_at, cost_usd)
       SELECT organization_id, $2, customer_id, id, 'alpha:1b', 'gateway', 'success', 1, now(), $3 FROM api_keys WHERE id = $1`,
      [keyId, providerId, costUsd],
    );

  it('creates, edits and deletes customers', async () => {
    const name = randomUUID();
    const created = await post('/customers', {
      name,
      type: 'project',
      audience: 'personal',
    });
    expect(created.body).toMatchObject({ name, audience: 'personal' });
    await post('/customers', { name }, 409);
    await post('/customers', { name: ' ' }, 400);
    await post('/customers', { name: randomUUID(), audience: 'public' }, 400);

    const path = `/customers/${id(created)}`;
    const updated = await patch(path, { externalId: name, enabled: false });
    expect(updated.body).toMatchObject({ externalId: name, enabled: false });
    await patch(`/customers/${customerId}`, { externalId: name }, 409);
    await patch(path, { organizationId: randomUUID() }, 400);

    await remove(path, 204);
    await http().get(`/api${path}`).expect(404);
  });

  it('returns the full key once and stores only its hash', async () => {
    const response = await post('/api-keys', {
      name: 'Production',
      customerId,
      models: [allow(enabled)],
    });
    expect(response.headers['cache-control']).toBe('no-store');
    const created = response.body as Key;
    const secret = created.key!;
    expect(secret).toMatch(/^exo_[A-Za-z0-9_-]{43}$/);
    expect(created).toMatchObject({
      keyPrefix: secret.slice(0, 12),
      status: 'active',
      spentUsd: '0',
      creditLimitUsd: null,
      settings: { max_tokens: 2048, temperature: 0.7, streaming: true },
      models: [{ modelId: enabled, inputPricePerMillionUsd: null }],
    });
    expect(created).not.toHaveProperty('keyHash');

    const [listed] = await list();
    expect(listed).not.toHaveProperty('key');
    expect(listed).not.toHaveProperty('keyHash');

    const row = await stored(created.id);
    expect(row.key_hash).toBe(
      createHash('sha256').update(secret).digest('hex'),
    );
    expect(JSON.stringify(row)).not.toContain(secret);
  });

  it('creates the customer along with the key, or neither', async () => {
    const name = randomUUID();
    const customer = { name, type: 'project', audience: 'external' };
    await post(
      '/api-keys',
      { name: 'a', customer, models: [allow(disabled)] },
      409,
    );
    const key = (await post('/api-keys', { name: 'a', customer })).body as Key;
    expect(key.customer).toMatchObject({ name, audience: 'external' });
    await post('/api-keys', { name: 'b', customer }, 409);
    await post('/api-keys', { name: 'b' }, 400);
    await post('/api-keys', { name: 'b', customer, customerId }, 400);
    await post('/api-keys', { name: 'b', customerId: randomUUID() }, 404);
    await remove(`/customers/${key.customerId}`, 204);
  });

  it('allows only selected models of the organization', async () => {
    const bad = (models: object[], status: number) =>
      post('/api-keys', { name: 'a', customerId, models }, status);
    await bad([allow(randomUUID())], 400);
    await bad([allow(enabled), allow(enabled)], 400);
    await bad([allow(disabled)], 409);
    expect(await list()).toEqual([]);

    const key = await issue();
    expect(key.models).toEqual([]);
    const path = `/api-keys/${key.id}`;
    await patch(path, { models: [allow(enabled), allow(disabled)] }, 409);
    await patch(path, { models: [allow(enabled)] });

    // An allowed model that is deselected later may stay on the list.
    await patch(`/models/${enabled}`, { enabled: false });
    const kept = await patch(path, {
      name: 'Renamed',
      models: [allow(enabled, { inputPricePerMillionUsd: '0.5' })],
    });
    expect(kept.body).toMatchObject({
      name: 'Renamed',
      models: [{ modelId: enabled, inputPricePerMillionUsd: '0.50000000' }],
    });
    expect((await patch(path, { models: [] })).body).toMatchObject({
      models: [],
    });
  });

  it.each([
    [{ settings: { max_tokens: 0 } }],
    [{ settings: { num_predict: 5 } }],
    [{ creditLimitUsd: '-1' }],
    [{ requestsPerMinute: 0 }],
    [{ expiresAt: '2000-01-01T00:00:00Z' }],
  ])('rejects %j', async (body) => {
    await post('/api-keys', { name: 'a', customerId, ...body }, 400);
  });

  it('pauses, resumes and reports why a key is unusable', async () => {
    const key = await issue({ creditLimitUsd: '1' });
    const path = `/api-keys/${key.id}`;
    const status = async (body: object) =>
      ((await patch(path, body)).body as Key).status;
    expect(await status({ enabled: false })).toBe('paused');
    expect(await status({ enabled: true })).toBe('active');
    await patch(`/customers/${customerId}`, { enabled: false });
    expect((await list())[0].status).toBe('customer_disabled');
    await patch(`/customers/${customerId}`, { enabled: true });
    await spend(key.id, 1);
    expect((await list())[0]).toMatchObject({
      status: 'out_of_credit',
      spentUsd: '1.00000000',
    });
    expect(await status({ creditLimitUsd: '5' })).toBe('active');
    expect(await status({ creditLimitUsd: null })).toBe('active');
  });

  it('revokes a key for good', async () => {
    const key = await issue();
    const path = `/api-keys/${key.id}`;
    const revoked = await post(`${path}/revoke`, {}, 200);
    expect(revoked.body).toMatchObject({ status: 'revoked' });
    expect(revoked.body).not.toHaveProperty('key');
    await post(`${path}/revoke`, {}, 409);
    await post(`${path}/regenerate`, {}, 409);
    await patch(path, { enabled: true }, 409);
  });

  it('regenerates a key, keeping its terms and what it has spent', async () => {
    const old = await issue({
      models: [allow(enabled, { outputPricePerMillionUsd: '2' })],
      creditLimitUsd: '10',
      requestsPerMinute: 60,
      settings: { max_tokens: 100 },
    });
    await spend(old.id, 4);
    const response = await post(`/api-keys/${old.id}/regenerate`);
    expect(response.headers['cache-control']).toBe('no-store');
    const next = response.body as Key;
    expect(next.id).not.toBe(old.id);
    expect(next.key).not.toBe(old.key);
    expect(next).toMatchObject({
      name: 'Production',
      status: 'active',
      creditLimitUsd: '10.00000000',
      requestsPerMinute: 60,
      settings: { max_tokens: 100 },
      spentUsd: '4.00000000',
      models: [{ modelId: enabled, outputPricePerMillionUsd: '2.00000000' }],
    });
    expect((await list()).map((key) => key.status)).toEqual([
      'active',
      'revoked',
    ]);
  });

  it('replaces a key only once when asked twice together', async () => {
    const key = await issue();
    const path = `/api/api-keys/${key.id}/regenerate`;
    const responses = await Promise.all([
      http().post(path).send({}),
      http().post(path).send({}),
    ]);
    expect(
      responses.map((response) => response.status).sort((a, b) => a - b),
    ).toEqual([201, 409]);
    expect(await list()).toHaveLength(2);
  });

  it('counts active keys and removes them with their customer', async () => {
    const key = await issue();
    await issue();
    await post(`/api-keys/${key.id}/revoke`, {}, 200);
    const all = (await http().get('/api/customers').expect(200)).body as Key[];
    expect(all.find((row) => row.id === customerId)).toMatchObject({
      activeKeys: 1,
    });
    await remove(`/customers/${customerId}`, 204);
    expect(await stored(key.id)).toBeUndefined();
  });

  it('gives an Ollama model its machine settings when first selected', async () => {
    const response = await http().get('/api/models').expect(200);
    const models = response.body as { id: string }[];
    expect(models.find((model) => model.id === enabled)).toMatchObject({
      providerType: 'ollama',
      providerOptions: { num_ctx: 8192, keep_alive: '5m', repeat_penalty: 1.1 },
    });
    await patch(`/models/${enabled}`, { providerOptions: { num_ctx: 4096 } });
    await patch(
      `/models/${enabled}`,
      { providerOptions: { num_predict: 5 } },
      400,
    );
  });
});
