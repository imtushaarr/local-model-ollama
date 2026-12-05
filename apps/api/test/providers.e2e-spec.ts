import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { fakeOllama } from './fake-ollama.js';
import { signedIn } from './signed-in.js';

interface ModelBody {
  name: string;
  enabled: boolean;
  installed: boolean;
  contextLength: number;
}

// Needs a migrated database. Everything created here is removed afterwards.
describe('Providers (e2e)', () => {
  let app: INestApplication<App>;
  let account: Awaited<ReturnType<typeof signedIn>>;
  let ollama: Awaited<ReturnType<typeof fakeOllama>>;
  const created: string[] = [];

  beforeAll(async () => {
    ollama = await fakeOllama(['alpha:1b', 'beta:2b']);
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    account = await signedIn(app);
  });

  afterAll(async () => {
    if (created.length) {
      await app
        .get(DataSource)
        .query(`DELETE FROM providers WHERE id = ANY($1)`, [created]);
    }
    await account?.remove();
    await app?.close();
    await ollama?.close();
  });

  const http = () => account.http();

  const add = async (baseUrl: string) => {
    const response = await http()
      .post('/api/providers')
      .send({ type: 'ollama', name: `test-${randomUUID()}`, baseUrl })
      .expect(201);
    const { id } = response.body as { id: string };
    created.push(id);
    return id;
  };

  const sync = async (id: string) => {
    const response = await http()
      .post(`/api/providers/${id}/sync`)
      .set('content-type', 'application/json')
      .expect(200);
    return (response.body as { models: ModelBody[] }).models;
  };

  it('discovers models, disabled, with their details', async () => {
    const id = await add(`${ollama.url}/`);
    const models = await sync(id);
    expect(models).toMatchObject([
      { name: 'alpha:1b', enabled: false, installed: true },
      { name: 'beta:2b', contextLength: 4096 },
    ]);
  });

  it('keeps choices on re-sync and marks removed models', async () => {
    ollama.state.models = ['alpha:1b', 'beta:2b'];
    const id = await add(ollama.url);
    await sync(id);
    await app
      .get(DataSource)
      .query(`UPDATE models SET enabled = true WHERE provider_id = $1`, [id]);
    ollama.state.models = ['alpha:1b'];
    expect(await sync(id)).toMatchObject([
      { name: 'alpha:1b', enabled: true, installed: true },
      { name: 'beta:2b', enabled: true, installed: false },
    ]);
    ollama.state.models = [];
    expect((await sync(id)).map((model) => model.installed)).toEqual([
      false,
      false,
    ]);
  });

  it('records an unreachable provider as unhealthy', async () => {
    const id = await add('http://127.0.0.1:1');
    const response = await http()
      .post(`/api/providers/${id}/check`)
      .set('content-type', 'application/json')
      .expect(200);
    expect(response.body).toMatchObject({
      healthStatus: 'unhealthy',
      lastError: 'Could not connect to Ollama at this address',
    });
    await http()
      .post(`/api/providers/${id}/sync`)
      .set('content-type', 'application/json')
      .expect(502);
  });

  it.each([
    'file:///etc/passwd',
    'http://user:pw@localhost:11434',
    'nonsense',
    // Internal places this server must not be pointed at.
    'http://169.254.169.254',
    'http://10.0.0.5:11434',
    'http://[::1]:11434',
  ])('rejects the address %s', async (baseUrl) => {
    await http()
      .post('/api/providers')
      .send({ type: 'ollama', name: randomUUID(), baseUrl })
      .expect(400);
  });

  it('refuses changes that are not sent as JSON', async () => {
    await http()
      .post('/api/providers')
      .type('form')
      .send({ type: 'ollama', name: randomUUID() })
      .expect(415);
  });

  it('cannot see or touch another organization’s provider', async () => {
    const database = app.get(DataSource);
    const organization = randomUUID();
    const provider = randomUUID();
    await database.query(
      `INSERT INTO organizations (id, name) VALUES ($1, 'Other')`,
      [organization],
    );
    try {
      await database.query(
        `INSERT INTO providers (id, organization_id, type, name) VALUES ($1, $2, 'ollama', 'Theirs')`,
        [provider, organization],
      );
      const list = await http().get('/api/providers').expect(200);
      expect(JSON.stringify(list.body)).not.toContain(provider);
      await http().get(`/api/providers/${provider}/models`).expect(404);
      await http()
        .delete(`/api/providers/${provider}`)
        .set('content-type', 'application/json')
        .expect(404);
    } finally {
      await database.query(`DELETE FROM organizations WHERE id = $1`, [
        organization,
      ]);
    }
  });
});
