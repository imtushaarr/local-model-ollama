import { z } from 'zod';
import { timezone } from '../common/timezone.js';
import { ALERT_PERIODS } from '../database/entities/alert.entity.js';
import { price } from '../models/model.schemas.js';

const name = z.string().trim().min(1).max(120);
const period = z.enum(ALERT_PERIODS);
const thresholdUsd = price.refine(
  (value) => Number(value) > 0,
  'The budget must be more than 0',
);

export const alertsQuery = z.strictObject({ timezone });
export const createBudget = z.strictObject({ name, period, thresholdUsd });
export const updateBudget = z
  .strictObject({ name, period, thresholdUsd, enabled: z.boolean() })
  .partial();

export type AlertsQuery = z.output<typeof alertsQuery>;
export type CreateBudget = z.output<typeof createBudget>;
export type UpdateBudget = z.output<typeof updateBudget>;
