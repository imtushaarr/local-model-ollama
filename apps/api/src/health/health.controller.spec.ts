import { ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { HealthController } from './health.controller.js';

const controllerWith = (query: () => Promise<unknown>) =>
  new HealthController({ query } as unknown as DataSource);

describe('HealthController', () => {
  it('reports ok when the database answers', async () => {
    const controller = controllerWith(async () => []);
    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('returns 503 when the database fails', async () => {
    const controller = controllerWith(async () => {
      throw new Error('down');
    });
    await expect(controller.check()).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
