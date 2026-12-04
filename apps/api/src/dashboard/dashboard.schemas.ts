import { z } from 'zod';
import { timezone } from '../common/timezone.js';

export const dashboardQuery = z.strictObject({
  days: z.enum(['7', '30', '90']).default('30').transform(Number),
  timezone,
});

export type DashboardQuery = z.output<typeof dashboardQuery>;
