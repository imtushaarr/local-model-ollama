import type { EntityManager } from 'typeorm';

export interface Totals {
  spentUsd: string;
  requests: number;
  inputTokens: string;
  outputTokens: string;
}

export const NO_USAGE: Totals = {
  spentUsd: '0',
  requests: 0,
  inputTokens: '0',
  outputTokens: '0',
};

/** Usage of each series: a key and every key it replaced or was replaced by. */
export async function usageBySeries(
  manager: EntityManager,
  organizationId: string,
  series: string[],
) {
  const rows: (Totals & { seriesId: string })[] = await manager.query(
    `SELECT k.series_id AS "seriesId",
            SUM(u.cost_usd)::text AS "spentUsd",
            SUM(u.request_count)::int AS "requests",
            SUM(u.input_tokens)::text AS "inputTokens",
            SUM(u.output_tokens)::text AS "outputTokens"
       FROM usage_records u
       JOIN api_keys k ON k.id = u.api_key_id AND k.organization_id = u.organization_id
      WHERE u.organization_id = $1 AND k.series_id = ANY($2)
      GROUP BY k.series_id`,
    [organizationId, series],
  );
  return new Map(rows.map(({ seriesId, ...totals }) => [seriesId, totals]));
}

export async function spendingBySeries(
  manager: EntityManager,
  organizationId: string,
  series: string[],
) {
  const usage = await usageBySeries(manager, organizationId, series);
  return new Map([...usage].map(([id, totals]) => [id, totals.spentUsd]));
}
