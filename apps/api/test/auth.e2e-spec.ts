import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { saveAccount } from '../src/auth/accounts.js';
import { configureApp } from '../src/configure-app.js';
import { signedIn } from './signed-in.js';

// Needs a migrated database. It works in organizations of its own and removes
// everything it creates.
describe('Accounts (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  const hasher = new PasswordHasher({ logN: 10 });
  const first = randomUUID();
  const organizations = [first];
  const run = randomUUID();
  const email = (name: string) => `${name}-${run}@example.test`;
  const password = 'correct horse battery';

  const account = async (name: string, secret = password) => {
    const saved = await saveAccount(db, hasher, email(name), secret, first);
    organizations.push(saved.organizationId);
    return saved;
  };
  const signIn = (body: object) =>
    request(app.getHttpServer()).post('/api/auth/sign-in').send(body);
  const cookieOf = (response: request.Response) =>
    (response.headers['set-cookie'] as unknown as string[])[0];
  const me = (cookie: string) =>
    request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie.split(';')[0]);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PasswordHasher)
      .useValue(hasher)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    await db.query(
      `INSERT INTO organizations (id, name) VALUES ($1, 'Accounts test')`,
      [first],
    );
  });

  afterAll(async () => {
    if (db?.isInitialized) {
      await db.query(`DELETE FROM customers WHERE organization_id = ANY($1)`, [
        organizations,
      ]);
      await db.query(`DELETE FROM organizations WHERE id = ANY($1)`, [
        organizations,
      ]);
    }
    await app?.close();
  });

  it('gives the first organization to the first account only', async () => {
    expect(await account('owner')).toEqual({
      created: true,
      organizationId: first,
    });
    expect((await account('second')).organizationId).not.toBe(first);
  });

  it('signs in with email and password, and out again', async () => {
    const response = await signIn({
      email: `  ${email('owner').toUpperCase()} `,
      password,
    }).expect(200, { email: email('owner') });
    const cookie = cookieOf(response);
    expect(cookie).toMatch(/^exorai_session=.+HttpOnly/);
    expect(cookie).toContain('SameSite=Lax');
    await me(cookie).expect(200, { email: email('owner') });

    // Neither the password nor the cookie's token is stored.
    const [stored] = await db.query<{ password_hash: string; id: string }[]>(
      `SELECT u.password_hash, s.id FROM users u JOIN sessions s ON s.user_id = u.id
        WHERE u.email = $1`,
      [email('owner')],
    );
    expect(stored.password_hash).toMatch(/^\$scrypt\$/);
    expect(cookie).not.toContain(stored.id);

    await request(app.getHttpServer())
      .post('/api/auth/sign-out')
      .set('Cookie', cookie.split(';')[0])
      .send({})
      .expect(204);
    await me(cookie).expect(401);
  });

  it('answers a wrong password and an unknown email alike', async () => {
    const wrong = { message: 'Wrong email or password' };
    const one = await signIn({ email: email('owner'), password: 'nope' });
    const two = await signIn({ email: email('nobody'), password });
    for (const response of [one, two]) {
      expect(response.status).toBe(401);
      expect(response.body).toMatchObject(wrong);
      expect(response.headers['set-cookie']).toBeUndefined();
    }
    await signIn({ email: 'not an email', password }).expect(400);
    await signIn({ email: email('owner'), password, name: 'x' }).expect(400);
  });

  it('refuses to sign in a page from another site', async () => {
    await signIn({ email: email('owner'), password })
      .set('Sec-Fetch-Site', 'cross-site')
      .set('Origin', 'https://elsewhere.example')
      .expect(403);
  });

  it('signs out everywhere when the password is reset', async () => {
    const cookie = cookieOf(
      await signIn({ email: email('second'), password }).expect(200),
    );
    expect((await account('second', 'a different one')).created).toBe(false);
    await me(cookie).expect(401);
    await signIn({ email: email('second'), password }).expect(401);
    await signIn({
      email: email('second'),
      password: 'a different one',
    }).expect(200);
  });

  it('changes the password, keeping only this browser signed in', async () => {
    await account('changer');
    const login = async (secret: string) =>
      cookieOf(
        await signIn({ email: email('changer'), password: secret }).expect(200),
      );
    const here = await login(password);
    const elsewhere = await login(password);
    const change = (body: object) =>
      request(app.getHttpServer())
        .post('/api/auth/password')
        .set('Cookie', here.split(';')[0])
        .send(body);
    const next = 'a brand new secret';

    await change({ currentPassword: 'wrong one', newPassword: next }).expect(
      400,
    );
    await change({ currentPassword: password, newPassword: 'short' }).expect(
      400,
    );
    await change({ currentPassword: password, newPassword: password }).expect(
      400,
    );
    await request(app.getHttpServer())
      .post('/api/auth/password')
      .send({ currentPassword: password, newPassword: next })
      .expect(401);
    await me(elsewhere).expect(200);

    const done = await change({
      currentPassword: password,
      newPassword: next,
    }).expect(204);
    await me(cookieOf(done)).expect(200);
    await me(here).expect(401);
    await me(elsewhere).expect(401);
    await signIn({ email: email('changer'), password }).expect(401);
    await login(next);
  });

  it('shows and renames the organization of the account only', async () => {
    const mine = await signedIn(app, organizations[0]);
    const theirs = await signedIn(app, organizations[2]);
    await mine
      .http()
      .patch('/api/settings/organization')
      .send({ name: '  Renamed  ' })
      .expect(200, { name: 'Renamed' });
    const seen = async (who: typeof mine) =>
      (
        (await who.http().get('/api/settings').expect(200)).body as {
          organization: { name: string };
        }
      ).organization.name;
    expect(await seen(mine)).toBe('Renamed');
    expect(await seen(theirs)).not.toBe('Renamed');
    await mine
      .http()
      .patch('/api/settings/organization')
      .send({ name: ' ' })
      .expect(400);
    await mine
      .http()
      .patch('/api/settings/organization')
      .send({ name: 'x', id: organizations[2] })
      .expect(400);
  });

  it('keeps each organization to itself', async () => {
    const mine = await signedIn(app, organizations[0]);
    const theirs = await signedIn(app, organizations[2]);
    const { body } = await mine
      .http()
      .post('/api/customers')
      .send({ name: 'Private', type: 'project', audience: 'internal' })
      .expect(201);
    const { id } = body as { id: string };
    expect((await theirs.http().get('/api/customers')).body).toEqual([]);
    await theirs.http().get(`/api/customers/${id}`).expect(404);
    await theirs.http().delete(`/api/customers/${id}`).send({}).expect(404);
    await mine.http().get(`/api/customers/${id}`).expect(200);
  });

  it('slows down password guessing', async () => {
    const guess = () => signIn({ email: email('target'), password: 'guess' });
    for (let attempt = 0; attempt < 10; attempt++) await guess().expect(401);
    const refused = await guess().expect(429);
    expect(refused.body).toMatchObject({
      message: 'Too many attempts. Try again later.',
    });
  });
});
