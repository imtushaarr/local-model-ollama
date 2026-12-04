import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/** A stand-in Ollama server whose installed models a test can change. */
export async function fakeOllama(initial: string[]) {
  const state = {
    models: initial,
    /** What a download announces, and whether it is allowed to finish. */
    pull: { sizeBytes: 100, hold: false, error: '' },
    /** How a chat is answered, and every chat request received. */
    chat: {
      words: ['Hello', ' there'],
      usage: { prompt_eval_count: 10, eval_count: 20 } as object,
      /** Answer with these statuses first, one per request. */
      failures: [] as number[],
      delayMs: 0,
      /** Stream the words, then never finish. */
      hang: false,
      requests: [] as Record<string, unknown>[],
    },
  };
  const server = createServer((request, response) => {
    const reply = (body: unknown) => {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(body));
    };
    if (request.url === '/api/version') return reply({ version: 'test' });
    if (request.url === '/api/tags') {
      return reply({
        models: state.models.map((name) => ({ name, size: 1234 })),
      });
    }
    if (request.url === '/api/pull') {
      let body = '';
      request.on('data', (chunk) => (body += String(chunk)));
      request.on('end', () => {
        const { model } = JSON.parse(body) as { model: string };
        const { sizeBytes, hold, error } = state.pull;
        const line = (value: object) =>
          response.write(`${JSON.stringify(value)}\n`);
        if (error) return response.end(`${JSON.stringify({ error })}\n`);
        line({ status: 'pulling manifest' });
        line({
          status: 'pulling',
          digest: 'a',
          total: sizeBytes,
          completed: sizeBytes / 2,
        });
        if (hold) return;
        state.models = [...state.models, model];
        line({ status: 'success' });
        response.end();
      });
      return;
    }
    if (request.url === '/api/chat') {
      let body = '';
      request.on('data', (chunk) => (body += String(chunk)));
      request.on('end', () => {
        const received = JSON.parse(body) as Record<string, unknown>;
        const { words, usage, failures, delayMs, hang, requests } = state.chat;
        requests.push(received);
        const failure = failures.shift();
        if (failure) {
          response.statusCode = failure;
          return reply({ error: `failing with ${failure}` });
        }
        const done = { done: true, done_reason: 'stop', ...usage };
        setTimeout(() => {
          if (!received.stream) {
            if (hang) return;
            return reply({
              message: { role: 'assistant', content: words.join('') },
              ...done,
            });
          }
          for (const content of words) {
            response.write(
              `${JSON.stringify({ message: { content }, done: false })}\n`,
            );
          }
          if (!hang) response.end(`${JSON.stringify(done)}\n`);
        }, delayMs);
      });
      return;
    }
    if (request.url === '/api/show') {
      return reply({
        capabilities: ['completion'],
        model_info: {
          'general.architecture': 'test',
          'test.context_length': 4096,
        },
      });
    }
    response.statusCode = 404;
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    state,
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
