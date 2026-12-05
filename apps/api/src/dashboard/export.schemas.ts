import { z } from 'zod';
import { timezone } from '../common/timezone.js';

const day = z.iso.date('Use a date such as 2026-01-31');
const id = z.uuid().toLowerCase().optional();

const selection = {
  from: day,
  to: day,
  timezone,
  customerId: id,
  /** A key together with those it replaced or was replaced by. */
  keySeriesId: id,
};

const inOrder = (query: { from: string; to: string }) => query.from <= query.to;
const outOfOrder = { message: 'The first day is after the last' };

export const reportQuery = z
  .strictObject(selection)
  .refine(inOrder, outOfOrder);

export const exportQuery = z
  .strictObject({
    // `summary`: totals to bill from. `requests`: one line for each request.
    contents: z.enum(['summary', 'requests']).default('summary'),
    ...selection,
  })
  .refine(inOrder, outOfOrder);

export type ReportQuery = z.output<typeof reportQuery>;
export type ExportQuery = z.output<typeof exportQuery>;
