import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './accounts.js';
import { email as emailSchema } from './auth.schemas.js';

export interface AccountInput {
  email: string;
  password: string;
  /** Whether to change the password of an account that already exists. */
  reset: boolean;
}

export function checkEmail(value: string) {
  const parsed = emailSchema.safeParse(value);
  if (!parsed.success) throw new Error('That is not an email address');
  return parsed.data;
}

export function checkPassword(value: string) {
  if (
    value.length < MIN_PASSWORD_LENGTH ||
    value.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error(
      `Use a password of ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`,
    );
  }
  return value;
}

/**
 * The account asked for without a terminal, or undefined to ask in one. The
 * password is never taken from the command line, which other users can read.
 */
export function givenAccount(
  args: string[],
  env: NodeJS.ProcessEnv,
  readStdin = () => readFileSync(0, 'utf8'),
): AccountInput | undefined {
  const { values } = parseArgs({
    args,
    options: {
      email: { type: 'string' },
      'password-stdin': { type: 'boolean' },
      reset: { type: 'boolean' },
    },
  });
  const address = values.email ?? env.ACCOUNT_EMAIL;
  if (!address) return undefined;

  const password = values['password-stdin']
    ? firstLine(readStdin())
    : env.ACCOUNT_PASSWORD_FILE
      ? firstLine(readFileSync(env.ACCOUNT_PASSWORD_FILE, 'utf8'))
      : env.ACCOUNT_PASSWORD;
  if (password === undefined) {
    throw new Error(
      'Give the password with --password-stdin, ACCOUNT_PASSWORD_FILE or ACCOUNT_PASSWORD',
    );
  }
  return {
    email: checkEmail(address),
    password: checkPassword(password),
    reset: values.reset ?? false,
  };
}

const firstLine = (text: string) => text.split(/\r?\n/, 1)[0];
