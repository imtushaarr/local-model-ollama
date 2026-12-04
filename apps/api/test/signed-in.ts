import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { SessionService } from '@nestjs/authentication';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { DEFAULT_ORGANIZATION_ID } from '../src/database/default-organization.js';

/** A throwaway account with a live session, for tests of protected routes. */
export async function signedIn(
  app: INestApplication,
  organizationId = DEFAULT_ORGANIZATION_ID,
) {
  const db = app.get(DataSource);
  const id = randomUUID();
  await db.query(
    `INSERT INTO users (id, organization_id, email, password_hash) VALUES ($1, $2, $3, 'none')`,
    [id, organizationId, `test-${id}@example.test`],
  );
  const { cookie } = await app.get(SessionService).create(id);
  const session = cookie.split(';')[0];
  return {
    /** supertest, sending this account's cookie. */
    http: () => request.agent(app.getHttpServer()).set('Cookie', session),
    remove: () => db.query(`DELETE FROM users WHERE id = $1`, [id]),
  };
}
