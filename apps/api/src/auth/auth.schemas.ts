import { z } from 'zod';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './accounts.js';

export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const signIn = z.strictObject({
  email,
  // No length rule beyond a ceiling: signing in must not reveal the rules.
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export const changePassword = z
  .strictObject({
    currentPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH),
    newPassword: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `Use at least ${MIN_PASSWORD_LENGTH} characters`,
      )
      .max(MAX_PASSWORD_LENGTH),
  })
  .refine((body) => body.newPassword !== body.currentPassword, {
    message: 'Choose a password different from the current one',
  });

export type SignIn = z.output<typeof signIn>;
export type ChangePassword = z.output<typeof changePassword>;
