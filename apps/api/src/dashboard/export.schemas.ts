import { z } from 'zod';
import { timezone } from '../common/timezone.js';

const day = z.iso.date('Use a date such as 2026-01-31');
const id = z.uuid().toLowerCase().optional();

export const exportQuery = z
  .strictObject({
    // `summary`: totals to bill from. `requests`: one line for each request.
    contents: z.enum(['summary', 'requests']).default('summary'),
    from: day,
    to: day,
    timezone,
    customerId: id,
    /** A key together with those it replaced or was replaced by. */
    keySeriesId: id,
  })
  .refine((query) => query.from <= query.to, {
    message: 'The first day is after the last',
  });

export type ExportQuery = z.output<typeof exportQuery>;
