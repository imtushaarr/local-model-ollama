import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * The application's one Prisma Client. Import PrismaModule and inject this;
 * do not construct another client.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('DATABASE_URL'),
        // Required: the adapter ignores the offset PostgreSQL sends, so times
        // read in any other session time zone would be shifted by it.
        options: '-c timezone=UTC',
      }),
      // Left out of results unless a query asks for them by name.
      omit: {
        apiKey: { keyHash: true },
        provider: { encryptedCredentials: true },
        user: { passwordHash: true },
      },
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
