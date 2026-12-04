import { randomUUID } from 'node:crypto';
import { createServer, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { Machine } from '../src/providers/machine.js';
import { ProviderCatalog } from '../src/providers/provider.catalog.js';
import { fakeOllama } from './fake-ollama.js';
import { signedIn } from './signed-in.js';

const GOOD_KEY = 'sk-good-0123456789';
const NEW_KEY = 'sk-new-0123456789';

interface Row {
  id: string;
  name: string;
  enabled: boolean;
  status: string;
  error: string | null;
}

// Needs a migrated database. Everything created here is removed afterwards.
describe('Integrations (e2e)', () => {
  let app: INestApplication<App>;
  let account: Awaited<ReturnType<typeof signedIn>>;
  let db: DataSource;
  let ollama: Awaited<ReturnType<typeof fakeOllama>>;
  let hosted: Server;
  const accepted = new Set([GOOD_KEY, NEW_KEY]);
  const created: string[] = [];
  const freeDiskBytes = 20e9;

  beforeAll(async () => {
    ollama = await fakeOllama([]);
    hosted = createServer((incoming, response) => {
      const key = incoming.headers.authorization?.replace('Bearer ', '') ?? '';
      response.setHeader('content-type', 'application/json');
      if (!accepted.has(key)) {
        response.statusCode = 401;
        return response.end(JSON.stringify({ error: `bad key ${key}` }));
      }
      response.end(
        JSON.stringify({
          data: [
            { id: 'big-model', context_length: 128000 },
            { id: 'small-model' },
            { id: 'small-model' },
          ],
        }),
      );
    });
    await new Promise<void>((done) => hosted.listen(0, '127.0.0.1', done));
    const { port } = hosted.address() as AddressInfo;

    const catalog = new ProviderCatalog();
    catalog.hosted = (type) =>
      type === 'ollama' ? undefined : { baseUrl: `http://127.0.0.1:${port}` };

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ProviderCatalog)
      .useValue(catalog)
      .overrideProvider(Machine)
      .useValue({
        capacity: async () => ({ freeDiskBytes, memoryBytes: 16e9 }),
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    account = await signedIn(app);
    db = app.get(DataSource);
  });

  afterAll(async () => {
    if (created.length) {
      await db.query(`DELETE FROM providers WHERE id = ANY($1)`, [created]);
    }
    await account?.remove();
    await app?.close();
    await ollama?.close();
    hosted?.close();
  });

  const http = () => account.http();
  const post = (path: string, body: object, status: number) =>
    http().post(`/api${path}`).send(body).expect(status);
  const get = async (path: string) =>
    (await http().get(`/api${path}`).expect(200)).body as Row[];

  const connect = async (body: object) => {
    const response = await post('/providers', body, 201);
    created.push((response.body as Row).id);
    return response;
  };
  const connectHosted = () =>
    connect({ type: 'openai', name: randomUUID(), apiKey: GOOD_KEY });
  const connectOllama = async () =>
    (
      (
        await connect({
          type: 'ollama',
          name: randomUUID(),
          baseUrl: ollama.url,
        })
      ).body as Row
    ).id;

  const storedCredentials = async (id: string) => {
    const rows: { encrypted_credentials: string }[] = await db.query(
      `SELECT encrypted_credentials FROM providers WHERE id = $1`,
      [id],
    );
    return rows[0].encrypted_credentials;
  };

  it('lists providers that can and cannot be connected', async () => {
    const catalog = (await http().get('/api/providers/catalog').expect(200))
      .body as { type: string; available: boolean }[];
    expect(catalog.find((entry) => entry.type === 'ollama')?.available).toBe(
      true,
    );
    expect(catalog.find((entry) => entry.type === 'anthropic')?.available).toBe(
      false,
    );
  });

  it('stores a key only encrypted, never returns it, and finds models', async () => {
    const response = await connectHosted();
    const { id } = response.body as Row;
    expect(JSON.stringify(response.body)).not.toContain(GOOD_KEY);
    expect(response.body).not.toHaveProperty('encryptedCredentials');
    expect(response.body).toMatchObject({ healthStatus: 'healthy' });

    const stored = await storedCredentials(id);
    expect(stored).toMatch(/^v1\./);
    expect(stored).not.toContain(GOOD_KEY);

    expect(await get(`/providers/${id}/models`)).toMatchObject([
      { name: 'big-model', contextLength: 128000, enabled: false },
      { name: 'small-model' },
    ]);
  });

  it('saves nothing for a rejected key, and does not repeat it', async () => {
    const name = randomUUID();
    const bad = 'sk-wrong-0123456789';
    const response = await post(
      '/providers',
      { type: 'openai', name, apiKey: bad },
      400,
    );
    expect(JSON.stringify(response.body)).not.toContain(bad);
    expect((await get('/providers')).map((row) => row.name)).not.toContain(
      name,
    );
  });

  it('takes no address for a hosted provider and no key for Ollama', async () => {
    const name = randomUUID();
    await post(
      '/providers',
      { type: 'openai', name, apiKey: GOOD_KEY, baseUrl: ollama.url },
      400,
    );
    await post('/providers', { type: 'openai', name }, 400);
    await post('/providers', { type: 'ollama', name, apiKey: GOOD_KEY }, 400);
    await post(
      '/providers',
      { type: 'anthropic', name, apiKey: GOOD_KEY },
      400,
    );
  });

  it('replaces a key only with one that works', async () => {
    const { id } = (await connectHosted()).body as Row;
    const before = await storedCredentials(id);
    const patch = (apiKey: string, status: number) =>
      http().patch(`/api/providers/${id}`).send({ apiKey }).expect(status);
    await patch('sk-wrong-0123456789', 400);
    expect(await storedCredentials(id)).toBe(before);
    await patch(NEW_KEY, 200);
    expect(await storedCredentials(id)).not.toBe(before);
  });

  it('will not decrypt a key copied from another provider', async () => {
    const one = ((await connectHosted()).body as Row).id;
    const two = ((await connectHosted()).body as Row).id;
    await db.query(
      `UPDATE providers SET encrypted_credentials = $1 WHERE id = $2`,
      [await storedCredentials(one), two],
    );
    const response = await post(`/providers/${two}/check`, {}, 200);
    expect(response.body).toMatchObject({
      healthStatus: 'unhealthy',
      lastError: 'The stored key could not be read. Replace it.',
    });
  });

  it('names a connection after its provider when no name is given', async () => {
    const first = (await connect({ type: 'openai', apiKey: GOOD_KEY }))
      .body as Row;
    const second = (await connect({ type: 'openai', apiKey: GOOD_KEY }))
      .body as Row;
    expect(first.name).toMatch(/^OpenAI( \d+)?$/);
    expect(second.name).not.toBe(first.name);
  });

  const downloads = (id: string) => get(`/providers/${id}/downloads`);
  const until = async (check: () => Promise<boolean>) => {
    await expect.poll(check, { timeout: 5000 }).toBe(true);
  };

  it('downloads an Ollama model and selects it', async () => {
    ollama.state.models = [];
    ollama.state.pull = { sizeBytes: 100, hold: false, error: '' };
    const id = await connectOllama();
    await post(`/providers/${id}/downloads`, { name: 'Mistral' }, 202);
    await until(async () => (await downloads(id)).length === 0);
    expect(await get(`/providers/${id}/models`)).toMatchObject([
      { name: 'mistral:latest', enabled: true, installed: true },
    ]);
  });

  it('reports a failed download and lets it be dismissed', async () => {
    ollama.state.pull = {
      sizeBytes: 100,
      hold: false,
      error: 'file does not exist',
    };
    const id = await connectOllama();
    await post(`/providers/${id}/downloads`, { name: 'nothing:1b' }, 202);
    await until(async () => (await downloads(id))[0]?.status === 'failed');
    expect((await downloads(id))[0].error).toBe('Ollama: file does not exist');
    await http()
      .delete(`/api/providers/${id}/downloads?name=nothing:1b`)
      .set('content-type', 'application/json')
      .expect(204);
    expect(await downloads(id)).toEqual([]);
  });

  it('cancels a download in progress and runs the next', async () => {
    ollama.state.models = [];
    ollama.state.pull = { sizeBytes: 100, hold: true, error: '' };
    const id = await connectOllama();
    await post(`/providers/${id}/downloads`, { name: 'first:1b' }, 202);
    await post(`/providers/${id}/downloads`, { name: 'second:1b' }, 202);
    await until(async () => (await downloads(id))[0].status === 'downloading');
    expect((await downloads(id))[1].status).toBe('queued');
    ollama.state.pull.hold = false;
    await http()
      .delete(`/api/providers/${id}/downloads?name=first:1b`)
      .set('content-type', 'application/json')
      .expect(204);
    await until(async () => (await downloads(id)).length === 0);
    expect(
      (await get(`/providers/${id}/models`)).map((row) => row.name),
    ).toEqual(['second:1b']);
  });

  it('will not fill the disk', async () => {
    const id = await connectOllama();
    const listed = await post(
      `/providers/${id}/downloads`,
      { name: 'llama3.3' },
      409,
    );
    expect(JSON.stringify(listed.body)).toContain('Not enough disk space');

    ollama.state.pull = { sizeBytes: 100e9, hold: true, error: '' };
    await post(`/providers/${id}/downloads`, { name: 'huge:70b' }, 202);
    await until(async () => (await downloads(id))[0]?.status === 'failed');
    expect((await downloads(id))[0].error).toContain('Not enough disk space');
  });

  it.each(['evil.example/ns/model', 'gpt-oss:120b-cloud', '../x', 'a b'])(
    'refuses to download %s',
    async (name) => {
      const id = await connectOllama();
      await post(`/providers/${id}/downloads`, { name }, 400);
    },
  );

  it('downloads only through Ollama', async () => {
    const { id } = (await connectHosted()).body as Row;
    await post(`/providers/${id}/downloads`, { name: 'mistral' }, 400);
  });
});
