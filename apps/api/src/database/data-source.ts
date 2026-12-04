// Entry point for the TypeORM command line (see the db:* scripts).
import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { databaseOptions } from './database.options.js';

const envFile = `${import.meta.dirname}/../../.env`;
if (existsSync(envFile)) process.loadEnvFile(envFile);

const url = process.env.DATABASE_URL;
if (!url)
  throw new Error('DATABASE_URL is not set (see apps/api/.env.example)');

export default new DataSource(databaseOptions(url));
