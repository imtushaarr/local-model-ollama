import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

// Needs a running PostgreSQL, configured through DATABASE_URL.
describe('API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/health', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200, { status: 'ok', database: 'up' });
  });

  it.each([
    'dashboard',
    'providers',
    'models',
    'customers',
    'alerts',
    'optimization',
    'settings',
  ])('GET /api/%s', async (path) => {
    await request(app.getHttpServer()).get(`/api/${path}`).expect(200);
  });
});
