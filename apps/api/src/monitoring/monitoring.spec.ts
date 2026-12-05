import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ErrorReporter, scrub } from './error-reporter.js';
import { backupCheck, httpCheck, tracker } from './watch.js';

describe('error reporting', () => {
  const sent: string[] = [];
  let time = 0;
  const reporter = (url?: string) =>
    new ErrorReporter({
      env: { ERROR_WEBHOOK_URL: url },
      now: () => time,
      send: (async (_url, init) => {
        sent.push(init?.body as string);
        return new Response(null);
      }) as typeof fetch,
    });
  beforeEach(() => {
    sent.length = 0;
    time = 0;
  });

  it('hides secrets and addresses', () => {
    const text = scrub(
      'exo_abcDEF123 Bearer zzz.yyy postgresql://me:pw@db/x a.b@example.test',
      500,
    );
    expect(text).toBe(
      'exo_[hidden] Bearer [hidden] postgresql://[hidden]@db/x [email]',
    );
  });

  it('sends nothing without a webhook', async () => {
    await reporter().report('api', 'boom');
    expect(sent).toEqual([]);
  });

  it('holds back repeats and floods', async () => {
    const one = reporter('https://hooks.example.test');
    await one.report('api', 'boom');
    await one.report('api', 'boom');
    expect(sent).toHaveLength(1);
    time += 11 * 60_000;
    await one.report('api', 'boom');
    expect(sent).toHaveLength(2);
    for (let i = 0; i < 100; i++) await one.report('browser', `noise ${i}`);
    expect(sent).toHaveLength(32);
    // A flood from browsers leaves room for the API's own errors.
    await one.report('api', 'another');
    expect(sent).toHaveLength(33);
  });

  it('survives an unreachable webhook', async () => {
    const broken = new ErrorReporter({
      env: { ERROR_WEBHOOK_URL: 'https://hooks.example.test' },
      send: () => Promise.reject(new Error('offline')),
    });
    await expect(broken.report('api', 'boom')).resolves.toBeUndefined();
  });
});

describe('health monitor', () => {
  it('tells of a lasting failure once, and of the recovery', () => {
    const news = tracker('API');
    expect(['x', 'x', 'x', 'x', undefined, undefined].map(news)).toEqual([
      undefined,
      undefined,
      'API: x',
      undefined,
      'API: recovered',
      undefined,
    ]);
    expect(news('x')).toBeUndefined();
    expect(news(undefined)).toBeUndefined();
  });

  it('names the database when the health check does', async () => {
    const check = httpCheck(
      'http://api.test',
      (async () =>
        new Response('{"status":"error","database":"down"}', {
          status: 503,
        })) as typeof fetch,
    );
    await expect(check()).resolves.toBe('the database is down');
  });

  it('notices missing and old backups', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'exorai-backups-'));
    const check = backupCheck(directory, 26);
    await expect(check()).resolves.toBe('there is none yet');
    const file = join(directory, 'exorai-1.dump.gpg');
    await writeFile(file, 'x');
    await expect(check()).resolves.toBeUndefined();
    const old = new Date(Date.now() - 48 * 3_600_000);
    await utimes(file, old, old);
    await expect(check()).resolves.toBe('the newest is 48 hours old');
    await rm(directory, { recursive: true });
  });
});
