import { z } from 'zod';

const isTimezone = (value: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

/** Decides where one day ends and the next begins. */
export const timezone = z
  .string()
  .max(64)
  // Names only: PostgreSQL reads a bare offset with the opposite sign.
  .regex(/^[A-Za-z]/)
  .refine(isTimezone, 'Unknown time zone')
  .default('UTC');
