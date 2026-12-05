import { z } from 'zod';
import { timezone } from '../common/timezone.js';

/** A leap year, and so the most days a chart or a query has to cover. */
export const MAX_DAYS = 366;

const day = z.iso.date('Use a date such as 2026-01-31');

/** The last `days` days, or `from` to `to`, both included. Thirty days if neither. */
export const dashboardQuery = z
  .strictObject({
    days: z.enum(['7', '30', '90']).transform(Number).optional(),
    from: day.optional(),
    to: day.optional(),
    timezone,
  })
  .refine(({ from, to }) => !from === !to, {
    message: 'Give both the first and the last day',
  })
  .refine(({ days, from }) => !(days && from), {
    message: 'Give a number of days or two dates, not both',
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: 'The first day is after the last',
  })
  .refine(
    ({ from, to }) =>
      !from ||
      !to ||
      (Date.parse(to) - Date.parse(from)) / 86_400_000 < MAX_DAYS,
    { message: `A range can cover at most ${MAX_DAYS} days` },
  );

export type DashboardQuery = z.output<typeof dashboardQuery>;
