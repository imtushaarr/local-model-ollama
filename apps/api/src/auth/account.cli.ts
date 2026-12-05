// Creates an account or resets its password. In a terminal it asks:
//   npm run account
// Without one, as on a server, from a built app:
//   echo "$PASSWORD" | node dist/auth/account.cli.js --email you@example.com --password-stdin
// An existing account is left alone unless --reset is added.
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { PasswordHasher } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../database/database.options.js';
import { User } from '../database/entities/user.entity.js';
import {
  checkEmail,
  checkPassword,
  givenAccount,
  type AccountInput,
} from './account-input.js';
import { MIN_PASSWORD_LENGTH, saveAccount } from './accounts.js';

const envFile = `${import.meta.dirname}/../../.env`;
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main() {
  const given = givenAccount(process.argv.slice(2), process.env);
  if (!given && !process.stdin.isTTY) {
    throw new Error(
      'No terminal: give --email and --password-stdin (or ACCOUNT_EMAIL and ACCOUNT_PASSWORD_FILE)',
    );
  }
  const url = process.env.DATABASE_URL;
  if (!url)
    throw new Error('DATABASE_URL is not set (see apps/api/.env.example)');

  const dataSource = await new DataSource(databaseOptions(url)).initialize();
  try {
    const exists = (email: string) =>
      dataSource.manager.existsBy(User, { email });
    const account = given ?? (await ask(exists));
    if (!account) return;
    if (!account.reset && (await exists(account.email))) {
      console.log('This account already exists and was left unchanged.');
      return;
    }
    const { created } = await saveAccount(
      dataSource,
      new PasswordHasher(),
      account.email,
      account.password,
    );
    console.log(
      created ? 'Account created. You can sign in now.' : 'Password changed.',
    );
  } finally {
    await dataSource.destroy();
  }
}

/** Asks in the terminal, never showing the password. */
async function ask(
  exists: (email: string) => Promise<boolean>,
): Promise<AccountInput | undefined> {
  // Swallows what is typed while a password is being entered.
  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  });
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

  try {
    const email = checkEmail(await terminal.question('Email: '));
    const reset = await exists(email);
    if (reset) {
      const answer = await terminal.question(
        'This account exists. Set a new password for it? (y/N) ',
      );
      if (answer.trim().toLowerCase() !== 'y') return undefined;
    }
    const password = checkPassword(
      await secret(`Password (at least ${MIN_PASSWORD_LENGTH} characters): `),
    );
    if ((await secret('Repeat the password: ')) !== password) {
      throw new Error('The passwords differ');
    }
    return { email, password, reset };
  } finally {
    terminal.close();
  }
}

await main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
