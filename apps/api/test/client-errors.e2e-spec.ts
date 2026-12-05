import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

// Needs a migrated database.
describe('Error reports and headers (e2e)', () => {
  let app: NestExpressApplication;
  const report = (body: object) =>
    request(app.getHttpServer()).post('/api/client-errors').send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app?.close());

  it('sets security headers and does not name its software', async () => {
    const { headers } = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(headers).toMatchObject({
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
    });
    expect(headers['x-powered-by']).toBeUndefined();
  });

  it('takes a small report from anyone, and nothing else', async () => {
    await report({ source: 'browser', message: 'test failure' }).expect(204);
    await report({ source: 'api', message: 'x' }).expect(400);
    await report({ source: 'browser', message: 'x'.repeat(501) }).expect(400);
    await report({ source: 'browser', message: 'x', extra: 1 }).expect(400);
  });

  it('limits how many one address may send', async () => {
    const statuses = [];
    for (let i = 0; i < 30; i++) {
      statuses.push((await report({ source: 'browser', message: 'x' })).status);
    }
    expect(statuses.at(-1)).toBe(429);
  });
});
