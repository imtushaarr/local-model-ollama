// `npm run account`: creates an account or resets its password.
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { PasswordHasher } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../database/database.options.js';
import { User } from '../database/entities/user.entity.js';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  saveAccount,
} from './accounts.js';
import { email as emailSchema } from './auth.schemas.js';

const envFile = `${import.meta.dirname}/../../.env`;
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Swallows what is typed while a password is being entered.
let hidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});

async function main() {
  if (!process.stdin.isTTY) throw new Error('Run this in a terminal');
  const url = process.env.DATABASE_URL;
  if (!url)
    throw new Error('DATABASE_URL is not set (see apps/api/.env.example)');

  const terminal = createInterface({
    input: process.stdin,
    output,
    terminal: true,
  });
  terminal.on('SIGINT', () => process.exit(130));
  const secret = async (question: string) => {
    process.stdout.write(question);
    hidden = true;
    const answer = await terminal.question('');
    hidden = false;
    process.stdout.write('\n');
    return answer;
  };

  const dataSource = await new DataSource(databaseOptions(url)).initialize();
  try {
    const parsed = emailSchema.safeParse(await terminal.question('Email: '));
    if (!parsed.success) throw new Error('That is not an email address');
    const exists = await dataSource.manager.existsBy(User, {
      email: parsed.data,
    });
    if (exists) {
      const answer = await terminal.question(
        'This account exists. Set a new password for it? (y/N) ',
      );
      if (answer.trim().toLowerCase() !== 'y') return;
    }

    const password = await secret(
      `Password (at least ${MIN_PASSWORD_LENGTH} characters): `,
    );
    if (
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      throw new Error(
        `Use ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`,
      );
    }
    if ((await secret('Repeat the password: ')) !== password) {
      throw new Error('The passwords differ');
    }

    const { created } = await saveAccount(
      dataSource,
      new PasswordHasher(),
      parsed.data,
      password,
    );
    console.log(
      created ? 'Account created. You can sign in now.' : 'Password changed.',
    );
  } finally {
    terminal.close();
    await dataSource.destroy();
  }
}

await main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
