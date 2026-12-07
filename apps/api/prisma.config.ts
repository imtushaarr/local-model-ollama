// Used by the Prisma command line only. The running API connects through
// src/prisma/prisma.service.ts.
import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

const envFile = `${import.meta.dirname}/.env`;
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // Not env('DATABASE_URL'): that would make `prisma generate` need a database
  // address, which image builds do not have.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
