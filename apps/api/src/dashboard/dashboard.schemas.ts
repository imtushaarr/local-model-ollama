import { z } from 'zod';

const isTimezone = (value: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const dashboardQuery = z.strictObject({
  days: z.enum(['7', '30', '90']).default('30').transform(Number),
  // Decides where one day ends and the next begins.
  timezone: z
    .string()
    .max(64)
    // Names only: PostgreSQL reads a bare offset with the opposite sign.
    .regex(/^[A-Za-z]/)
    .refine(isTimezone, 'Unknown time zone')
    .default('UTC'),
});

export type DashboardQuery = z.output<typeof dashboardQuery>;
