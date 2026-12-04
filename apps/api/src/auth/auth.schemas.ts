import { z } from 'zod';
import { MAX_PASSWORD_LENGTH } from './accounts.js';

export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const signIn = z.strictObject({
  email,
  // No length rule beyond a ceiling: signing in must not reveal the rules.
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export type SignIn = z.output<typeof signIn>;
