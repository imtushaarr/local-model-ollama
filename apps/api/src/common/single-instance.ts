import { setTimeout as sleep } from 'node:timers/promises';
import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'pg';

const LOCK = `hashtextextended('exorai:api', 0)`;

/**
 * Holds a PostgreSQL advisory lock until released. Throws if another process
 * has it. `onLost` runs if the connection, and with it the lock, goes away.
 */
export async function claimSingleInstance(
  url: string,
  onLost: () => void,
  attempts = 10,
) {
  const client = new Client({ connectionString: url, keepAlive: true });
  let released = false;
  let held = false;
  const lost = () => {
    if (held && !released) {
      released = true;
      onLost();
    }
  };
  client.on('error', lost);
  client.on('end', lost);
  await client.connect();

  for (let attempt = 1; !held; attempt++) {
    const { rows } = await client.query<{ locked: boolean }>(
      `SELECT pg_try_advisory_lock(${LOCK}) AS locked`,
    );
    held = rows[0].locked;
    if (held) break;
    // A server being replaced may take a moment to let go.
    if (attempt >= attempts) {
      await client.end();
      throw new Error(
        'Another Exorai API is already using this database. Run only one: rate limits and reserved credit are kept in its memory.',
      );
    }
    await sleep(1_000);
  }

  return async () => {
    released = true;
    await client.end();
  };
}

/** In production, lets only one API process serve a database. */
@Injectable()
export class SingleInstance implements OnModuleInit, OnModuleDestroy {
  private release?: () => Promise<void>;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    if (this.config.get('NODE_ENV') !== 'production') return;
    this.release = await claimSingleInstance(
      this.config.getOrThrow<string>('DATABASE_URL'),
      () => {
        new Logger(SingleInstance.name).error(
          'Lost the single-instance lock; stopping so that it can be taken again',
        );
        process.exit(1);
      },
    );
  }

  async onModuleDestroy() {
    await this.release?.();
  }
}
