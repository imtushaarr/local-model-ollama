import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DEFAULT_ORGANIZATION_ID } from '../src/database/default-organization.js';
import { signedIn } from './signed-in.js';

// Needs a migrated database (npm run db:migrate).
describe('Customers (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let account: Awaited<ReturnType<typeof signedIn>>;
  const customers: string[] = [];
  const providers: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app as never);
    await app.init();
    db = app.get(DataSource);
    account = await signedIn(app);
  });

  afterAll(async () => {
    await db.query(`DELETE FROM usage_records WHERE customer_id = ANY($1)`, [
      customers,
    ]);
    await db.query(`DELETE FROM customers WHERE id = ANY($1)`, [customers]);
    await db.query(`DELETE FROM providers WHERE id = ANY($1)`, [providers]);
    await account.remove();
    await app.close();
  });

  interface Customer {
    id: string;
    createdAt: string;
    updatedAt: string;
    activeKeys?: number;
  }

  const create = async () => {
    const response = await account
      .http()
      .post('/api/customers')
      .send({ name: randomUUID() })
      .expect(201);
    const customer = response.body as Customer;
    customers.push(customer.id);
    return customer;
  };

  const storedTimes = async (id: string) => {
    const [row] = await db.query<{ created_at: Date; updated_at: Date }[]>(
      `SELECT created_at, updated_at FROM customers WHERE id = $1`,
      [id],
    );
    return {
      createdAt: row.created_at.getTime(),
      updatedAt: row.updated_at.getTime(),
    };
  };

  const addKey = (customerId: string, revokedAt: Date | null) => {
    const hash = randomUUID().replaceAll('-', '').repeat(2);
    return db.query(
      `INSERT INTO api_keys (organization_id, customer_id, name, key_prefix, key_hash, revoked_at)
       VALUES ($1, $2, 'test', 'exo_test', $3, $4)`,
      [DEFAULT_ORGANIZATION_ID, customerId, hash, revokedAt],
    );
  };

  it('returns the stored fields and times, and counts only active keys', async () => {
    const { id } = await create();
    await addKey(id, null);
    await addKey(id, new Date());

    const list = (await account.http().get('/api/customers').expect(200))
      .body as Customer[];
    const listed = list.find((customer) => customer.id === id)!;

    expect(Object.keys(listed).sort()).toEqual([
      'activeKeys',
      'audience',
      'createdAt',
      'enabled',
      'externalId',
      'id',
      'name',
      'organizationId',
      'type',
      'updatedAt',
    ]);
    expect(listed.activeKeys).toBe(1);
    // To the millisecond: no time zone shift between the database and the API.
    const stored = await storedTimes(id);
    expect(Date.parse(listed.createdAt)).toBe(stored.createdAt);
    expect(Math.abs(Date.now() - stored.createdAt)).toBeLessThan(60_000);
  });

  it('moves updatedAt when something changes, and only then', async () => {
    const { id } = await create();
    const before = await storedTimes(id);
    const path = `/api/customers/${id}`;

    await account.http().patch(path).send({}).expect(200);
    expect(await storedTimes(id)).toEqual(before);

    await account.http().patch(path).send({ enabled: false }).expect(200);
    const after = await storedTimes(id);
    expect(after.createdAt).toBe(before.createdAt);
    expect(after.updatedAt).toBeGreaterThan(before.updatedAt);
    expect(after.updatedAt - before.updatedAt).toBeLessThan(60_000);
  });

  it('stores a time written through Prisma as the same instant', async () => {
    const { id } = await create();
    const when = new Date('2020-06-15T12:34:56.789Z');
    await app
      .get(PrismaService, { strict: false })
      .customer.update({ where: { id }, data: { createdAt: when } });
    expect((await storedTimes(id)).createdAt).toBe(when.getTime());
  });

  it('keeps a customer that has usage history', async () => {
    const { id } = await create();
    const [provider] = await db.query<{ id: string }[]>(
      `INSERT INTO providers (organization_id, type, name) VALUES ($1, 'ollama', $2) RETURNING id`,
      [DEFAULT_ORGANIZATION_ID, randomUUID()],
    );
    providers.push(provider.id);
    await db.query(
      `INSERT INTO usage_records (organization_id, provider_id, customer_id, model_name, source, status, occurred_at)
       VALUES ($1, $2, $3, 'test', 'provider', 'success', now())`,
      [DEFAULT_ORGANIZATION_ID, provider.id, id],
    );

    const response = await account
      .http()
      .delete(`/api/customers/${id}`)
      .send({})
      .expect(409);
    expect(response.body).toMatchObject({
      message: 'This customer has usage history. Disable it instead.',
    });
    await account.http().get(`/api/customers/${id}`).expect(200);
  });
});
