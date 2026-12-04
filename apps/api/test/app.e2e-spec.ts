import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { signedIn } from './signed-in.js';

// Needs a running PostgreSQL, configured through DATABASE_URL.
describe('API (e2e)', () => {
  let app: INestApplication<App>;
  let account: Awaited<ReturnType<typeof signedIn>>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    account = await signedIn(app);
  });

  afterAll(async () => {
    await account?.remove();
    await app?.close();
  });

  it('GET /api/health', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200, { status: 'ok', database: 'up' });
  });

  const managed = [
    'dashboard',
    'providers',
    'models',
    'customers',
    'api-keys',
    'alerts',
    'optimization',
    'settings',
    'auth/me',
  ];

  it.each(managed)('GET /api/%s', async (path) => {
    await account.http().get(`/api/${path}`).expect(200);
  });

  it.each(managed)('GET /api/%s needs signing in', async (path) => {
    await request(app.getHttpServer()).get(`/api/${path}`).expect(401);
    await request(app.getHttpServer())
      .get(`/api/${path}`)
      .set('Cookie', 'exorai_session=made-up')
      .expect(401);
  });
});
