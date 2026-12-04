import { randomUUID } from 'node:crypto';
import { createServer, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ProviderCatalog } from '../src/providers/provider.catalog.js';
import { fakeOllama } from './fake-ollama.js';
import { signedIn } from './signed-in.js';

const PROVIDER_KEY = 'sk-provider-0123456789';

interface Key {
  id: string;
  key: string;
  customerId: string;
  status: string;
  spentUsd: string;
  requests: number;
}

interface Record_ {
  status: string;
  http_status: number;
  input_tokens: string;
  output_tokens: string;
  cost_usd: string;
  error_message: string | null;
}

// Needs a migrated database. Everything created here is removed afterwards.
describe('Gateway (e2e)', () => {
  let app: NestExpressApplication;
  let account: Awaited<ReturnType<typeof signedIn>>;
  let db: DataSource;
  let url: string;
  let ollama: Awaited<ReturnType<typeof fakeOllama>>;
  let hosted: Server;
  const hostedRequests: Record<string, unknown>[] = [];
  const providers: string[] = [];
  const customers: string[] = [];
  let modelId: string;

  beforeAll(async () => {
    ollama = await fakeOllama(['alpha:latest', 'beta:1b']);
    hosted = createServer((incoming, response) => {
      response.setHeader('content-type', 'application/json');
      if (incoming.url === '/models') {
        return response.end(JSON.stringify({ data: [{ id: 'big-model' }] }));
      }
      let body = '';
      incoming.on('data', (chunk) => (body += String(chunk)));
      incoming.on('end', () => {
        const received = JSON.parse(body) as Record<string, unknown>;
        hostedRequests.push(received);
        if (received.temperature === 2) {
          response.statusCode = 400;
          return response.end(
            JSON.stringify({ error: { message: `too hot ${PROVIDER_KEY}` } }),
          );
        }
        const usage = { prompt_tokens: 7, completion_tokens: 3 };
        if (!received.stream) {
          return response.end(
            JSON.stringify({
              choices: [{ index: 0, message: { content: 'Hi' } }],
              usage,
            }),
          );
        }
        const send = (value: object) =>
          response.write(`data: ${JSON.stringify(value)}\n\n`);
        send({ choices: [{ index: 0, delta: { content: 'Hi' } }] });
        send({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
        send({ choices: [], usage });
        response.end('data: [DONE]\n\n');
      });
    });
    await new Promise<void>((done) => hosted.listen(0, '127.0.0.1', done));
    const { port } = hosted.address() as AddressInfo;
    const catalog = new ProviderCatalog();
    catalog.hosted = (type) =>
      type === 'ollama' ? undefined : { baseUrl: `http://127.0.0.1:${port}` };

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ProviderCatalog)
      .useValue(catalog)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    account = await signedIn(app);
    url = (await app.getUrl()).replace('[::1]', '127.0.0.1');
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await account?.remove();
    await app?.close();
    await ollama?.close();
    hosted?.close();
  });

  const http = () => account.http();
  const post = async (path: string, body: object, status = 201) =>
    (await http().post(`/api${path}`).send(body).expect(status)).body as {
      id: string;
      models: { id: string }[];
    };

  const connect = async (body: object) => {
    const { id } = await post('/providers', { name: randomUUID(), ...body });
    providers.push(id);
    const { models } = await post(`/providers/${id}/sync`, {}, 200);
    for (const model of models) {
      await http().patch(`/api/models/${model.id}`).send({ enabled: true });
    }
    return models.map((model) => model.id);
  };

  beforeEach(async () => {
    Object.assign(ollama.state.chat, {
      words: ['Hello', ' there'],
      usage: { prompt_eval_count: 10, eval_count: 20 },
      failures: [],
      delayMs: 0,
      hang: false,
      requests: [],
    });
    hostedRequests.length = 0;
    [modelId] = await connect({ type: 'ollama', baseUrl: ollama.url });
  });

  afterEach(async () => {
    await db.query(`DELETE FROM usage_records WHERE provider_id = ANY($1)`, [
      providers,
    ]);
    await db.query(`DELETE FROM customers WHERE id = ANY($1)`, [customers]);
    await db.query(`DELETE FROM providers WHERE id = ANY($1)`, [providers]);
    providers.length = customers.length = 0;
  });

  /** A key priced at $1 per input and $2 per output million tokens. */
  const issue = async (terms: object = {}, model = modelId) => {
    const created = (await post('/api-keys', {
      name: 'Gateway test',
      customer: { name: randomUUID() },
      models: [
        {
          modelId: model,
          inputPricePerMillionUsd: '1',
          outputPricePerMillionUsd: '2',
        },
      ],
      ...terms,
    })) as unknown as Key;
    customers.push(created.customerId);
    return created;
  };

  const chat = (key: Key, body: object = {}) =>
    http()
      .post('/api/v1/chat/completions')
      .set('authorization', `Bearer ${key.key}`)
      .send({
        model: 'alpha',
        messages: [{ role: 'user', content: 'Hi' }],
        ...body,
      });
  const current = async (key: Key) =>
    ((await http().get('/api/api-keys')).body as Key[]).find(
      (other) => other.id === key.id,
    )!;
  const records = (key: Key): Promise<Record_[]> =>
    db.query(
      `SELECT * FROM usage_records WHERE api_key_id = $1 ORDER BY occurred_at`,
      [key.id],
    );
  const sent = () =>
    ollama.state.chat.requests.at(-1) as {
      options: Record<string, unknown>;
      keep_alive: string;
    };
  const patch = (key: Key, body: object) =>
    http().patch(`/api/api-keys/${key.id}`).send(body).expect(200);

  it('answers in OpenAI’s shape and records tokens and cost', async () => {
    const key = await issue();
    const response = await chat(key).expect(200);
    expect(response.body).toMatchObject({
      object: 'chat.completion',
      model: 'alpha:latest',
      choices: [{ message: { content: 'Hello there' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
    });
    expect(await records(key)).toMatchObject([
      {
        status: 'success',
        http_status: 200,
        input_tokens: '10',
        output_tokens: '20',
        cost_usd: '0.00005000',
      },
    ]);
    expect(await current(key)).toMatchObject({
      spentUsd: '0.00005000',
      requests: 1,
    });
  });

  it('applies the key’s settings and the model’s machine options', async () => {
    const key = await issue({
      settings: { max_tokens: 100, temperature: 0.2, top_k: 7 },
    });
    await chat(key).expect(200);
    expect(sent().options).toMatchObject({
      num_predict: 100,
      temperature: 0.2,
      top_k: 7,
      num_ctx: 8192,
      repeat_penalty: 1.1,
    });
    expect(sent().keep_alive).toBe('5m');

    // A request may ask for less, never more, and cannot reach other options.
    await chat(key, { max_tokens: 5, temperature: 1.5 }).expect(200);
    expect(sent().options).toMatchObject({ num_predict: 5, temperature: 1.5 });
    await chat(key, {
      max_completion_tokens: 9999,
      options: { num_predict: 9999 },
    }).expect(200);
    expect(sent().options.num_predict).toBe(100);
  });

  it('streams, with usage only when asked for', async () => {
    const key = await issue();
    const response = await chat(key, { stream: true }).expect(200);
    expect(response.headers['content-type']).toContain('text/event-stream');
    const lines = response.text.split('\n\n').filter(Boolean);
    expect(lines.at(-1)).toBe('data: [DONE]');
    expect(response.text).toContain('"content":"Hello"');
    expect(response.text).not.toContain('prompt_tokens');
    const asked = await chat(key, {
      stream: true,
      stream_options: { include_usage: true },
    });
    expect(asked.text).toContain('"total_tokens":30');
    expect(await records(key)).toHaveLength(2);
  });

  it('refuses callers without a usable key', async () => {
    const key = await issue();
    const refused = async (status: number, code: string, as: Key = key) => {
      const response = await chat(as).expect(status);
      expect(response.body).toMatchObject({ error: { code } });
    };
    await refused(401, 'invalid_api_key', { ...key, key: 'exo_wrong' });
    await patch(key, { enabled: false });
    await refused(403, 'key_paused');
    await patch(key, { enabled: true });
    await http()
      .patch(`/api/customers/${key.customerId}`)
      .send({ enabled: false });
    await refused(403, 'key_paused');
    await http()
      .patch(`/api/customers/${key.customerId}`)
      .send({ enabled: true });
    await db.query(`UPDATE api_keys SET expires_at = now() WHERE id = $1`, [
      key.id,
    ]);
    await refused(401, 'invalid_api_key');
    await db.query(`UPDATE api_keys SET expires_at = NULL WHERE id = $1`, [
      key.id,
    ]);
    await post(`/api-keys/${key.id}/revoke`, {}, 200);
    await refused(401, 'invalid_api_key');
    expect(ollama.state.chat.requests).toEqual([]);
  });

  it('reaches only the key’s selected models', async () => {
    const key = await issue();
    await chat(key, { model: 'beta:1b' }).expect(404);
    const list = await http()
      .get('/api/v1/models')
      .set('authorization', `Bearer ${key.key}`)
      .expect(200);
    expect(list.body).toMatchObject({ data: [{ id: 'alpha:latest' }] });
    await http().patch(`/api/models/${modelId}`).send({ enabled: false });
    await chat(key).expect(404);
  });

  it('tells models with the same name apart by connection', async () => {
    const [second] = await connect({ type: 'ollama', baseUrl: ollama.url });
    const key = await issue({ models: [{ modelId }, { modelId: second }] });
    const list = await http()
      .get('/api/v1/models')
      .set('authorization', `Bearer ${key.key}`);
    const ids = (list.body as { data: { id: string }[] }).data.map((m) => m.id);
    expect(ids).toHaveLength(2);
    await chat(key, { model: 'alpha:latest' }).expect(404);
    await chat(key, { model: ids[0] }).expect(200);
  });

  it('cuts a key off when its credit is gone, replacements included', async () => {
    // Enough for the 20 output tokens once.
    const key = await issue({ creditLimitUsd: '0.00006' });
    await chat(key).expect(200);
    // What is left caps the next answer.
    ollama.state.chat.usage = { prompt_eval_count: 5, eval_count: 3 };
    await patch(key, { creditLimitUsd: '0.0001' });
    await chat(key).expect(200);
    expect(sent().options.num_predict as number).toBeLessThanOrEqual(25);
    await patch(key, { creditLimitUsd: '0.00006' });
    const response = await chat(key).expect(402);
    expect(response.body).toMatchObject({
      error: { code: 'insufficient_quota' },
    });
    const next = (await post(
      `/api-keys/${key.id}/regenerate`,
      {},
    )) as unknown as Key;
    await chat(next).expect(402);
  });

  it('does not let simultaneous requests share the same credit', async () => {
    const key = await issue({ creditLimitUsd: '0.0002' });
    ollama.state.chat.delayMs = 200;
    const responses = await Promise.all([chat(key), chat(key), chat(key)]);
    expect(responses.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 402, 402,
    ]);
  });

  it('limits requests per minute', async () => {
    const key = await issue({ requestsPerMinute: 2 });
    await chat(key).expect(200);
    await chat(key).expect(200);
    const response = await chat(key).expect(429);
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('retries a failing provider as often as the key says', async () => {
    const key = await issue({ settings: { retry_attempts: 1 } });
    ollama.state.chat.failures = [503];
    await chat(key).expect(200);
    ollama.state.chat.failures = [503, 503];
    await chat(key).expect(502);
    expect(ollama.state.chat.requests).toHaveLength(4);
    expect((await records(key)).at(-1)).toMatchObject({
      status: 'error',
      cost_usd: '0.00000000',
    });
  });

  it('gives up after the key’s timeout', async () => {
    const key = await issue({ settings: { timeout_ms: 1000 } });
    ollama.state.chat.hang = true;
    await chat(key).expect(504);
    expect(await records(key)).toMatchObject([{ status: 'timeout' }]);
  });

  it('charges for what a caller received before leaving', async () => {
    const key = await issue();
    ollama.state.chat.hang = true;
    const leave = new AbortController();
    const response = await fetch(`${url}/api/v1/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${key.key}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'alpha',
        stream: true,
        messages: [{ role: 'user', content: 'Hi' }],
      }),
      signal: leave.signal,
    });
    await response.body!.getReader().read();
    leave.abort();
    await expect.poll(async () => (await records(key)).length).toBe(1);
    const [record] = await records(key);
    expect(record.status).toBe('cancelled');
    expect(Number(record.output_tokens)).toBeGreaterThan(0);
    expect(Number(record.cost_usd)).toBeGreaterThan(0);
  });

  it('accepts long conversations and refuses remote images', async () => {
    const key = await issue();
    await chat(key, {
      messages: [{ role: 'user', content: 'x'.repeat(300_000) }],
    }).expect(200);
    await chat(key, {
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: 'http://10.0.0.1/a.png' } },
          ],
        },
      ],
    }).expect(400);
    await chat(key, { n: 3 }).expect(400);
  });

  it('calls a hosted provider with its key, without leaking it', async () => {
    const [hostedModel] = await connect({
      type: 'openai',
      apiKey: PROVIDER_KEY,
    });
    const key = await issue({}, hostedModel);
    const whole = await chat(key, { model: 'big-model' }).expect(200);
    expect(whole.body).toMatchObject({
      usage: { prompt_tokens: 7, completion_tokens: 3 },
    });
    expect(hostedRequests[0]).toMatchObject({
      model: 'big-model',
      max_completion_tokens: 2048,
    });
    const streamed = await chat(key, { model: 'big-model', stream: true });
    expect(streamed.text).toContain('data: [DONE]');
    const refused = await chat(key, {
      model: 'big-model',
      temperature: 2,
    }).expect(400);
    expect(JSON.stringify(refused.body)).not.toContain(PROVIDER_KEY);
    expect((await records(key)).map((r) => r.status)).toEqual([
      'success',
      'success',
      'error',
    ]);
    expect(await current(key)).toMatchObject({ spentUsd: '0.00002600' });
  });
});
