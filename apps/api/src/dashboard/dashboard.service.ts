import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { DashboardQuery } from './dashboard.schemas.js';

export interface Usage {
  requests: number;
  failed: number;
  inputTokens: string;
  outputTokens: string;
  costUsd: string;
}

export interface Group extends Usage {
  id: string;
  name: string;
  detail: string;
}

export interface RecentRequest {
  id: string;
  occurredAt: Date;
  model: string;
  provider: string;
  customer: string | null;
  apiKey: string | null;
  status: string;
  httpStatus: number | null;
  errorMessage: string | null;
  latencyMs: number | null;
  inputTokens: string;
  outputTokens: string;
  costUsd: string;
}

const RECENT = 20;

const USAGE = `
  COALESCE(SUM(u.request_count), 0)::int AS "requests",
  COALESCE(SUM(u.request_count) FILTER (WHERE u.status IN ('error', 'timeout')), 0)::int AS "failed",
  COALESCE(SUM(u.input_tokens), 0)::text AS "inputTokens",
  COALESCE(SUM(u.output_tokens), 0)::text AS "outputTokens",
  COALESCE(SUM(u.cost_usd), 0)::numeric(18, 8)::text AS "costUsd"`;

/** The days $3 to $4 in time zone $2, both included. */
const IN_RANGE = `
  u.organization_id = $1
  AND u.occurred_at >= $3::date::timestamp AT TIME ZONE $2
  AND u.occurred_at < ($4::date + 1)::timestamp AT TIME ZONE $2
  AND u.occurred_at <= now()`;

@Injectable()
export class DashboardService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async get(organizationId: string, asked: DashboardQuery) {
    const { timezone } = asked;
    // One snapshot, so that every figure on the page agrees.
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      // The two dates asked for, or the last so many days up to today.
      const [{ from, to, days }] = await manager.query<
        { from: string; to: string; days: number }[]
      >(
        `WITH today AS (SELECT (now() AT TIME ZONE $1)::date AS date),
         range AS (
           SELECT COALESCE($2::date, today.date - ($4::int - 1)) AS first,
                  COALESCE($3::date, today.date) AS last
             FROM today
         )
         SELECT to_char(first, 'YYYY-MM-DD') AS "from",
                to_char(last, 'YYYY-MM-DD') AS "to",
                last - first + 1 AS "days"
           FROM range`,
        [timezone, asked.from ?? null, asked.to ?? null, asked.days ?? 30],
      );
      const range = [organizationId, timezone, from, to];
      const query = <T>(sql: string, parameters: unknown[] = range) =>
        manager.query<T[]>(sql, parameters);

      const [totals] = await query<Usage & { averageLatencyMs: number | null }>(
        `SELECT ${USAGE},
                ROUND(AVG(u.latency_ms) FILTER (WHERE u.status = 'success'))::int AS "averageLatencyMs"
           FROM usage_records u
          WHERE ${IN_RANGE}`,
      );

      const daily = await query<Usage & { date: string }>(
        `WITH day AS (
           SELECT $3::date + offs AS date
             FROM generate_series(0, $4::date - $3::date) AS offs
         )
         SELECT to_char(day.date, 'YYYY-MM-DD') AS "date", ${USAGE}
           FROM day
           LEFT JOIN usage_records u
             ON ${IN_RANGE}
            AND (u.occurred_at AT TIME ZONE $2)::date = day.date
          GROUP BY day.date
          ORDER BY day.date`,
      );

      const byModel = await query<Group>(
        `SELECT concat(u.provider_id, '/', u.model_name) AS "id",
                u.model_name AS "name", p.name AS "detail", ${USAGE}
           FROM usage_records u
           JOIN providers p ON p.id = u.provider_id AND p.organization_id = u.organization_id
          WHERE ${IN_RANGE}
          GROUP BY u.provider_id, u.model_name, p.name
          ORDER BY SUM(u.cost_usd) DESC, SUM(u.request_count) DESC, u.model_name`,
      );

      const byCustomer = await query<Group>(
        `SELECT c.id AS "id", c.name AS "name", c.audience AS "detail", ${USAGE}
           FROM usage_records u
           JOIN customers c ON c.id = u.customer_id AND c.organization_id = u.organization_id
          WHERE ${IN_RANGE}
          GROUP BY c.id, c.name, c.audience
          ORDER BY SUM(u.cost_usd) DESC, SUM(u.request_count) DESC, c.name`,
      );

      // A regenerated key is still the same key: group by series, newest name.
      const byKey = await query<Group>(
        `SELECT k.series_id AS "id",
                (array_agg(k.name ORDER BY k.created_at DESC))[1] AS "name",
                c.name AS "detail", ${USAGE}
           FROM usage_records u
           JOIN api_keys k ON k.id = u.api_key_id AND k.organization_id = u.organization_id
           JOIN customers c ON c.id = k.customer_id AND c.organization_id = k.organization_id
          WHERE ${IN_RANGE}
          GROUP BY k.series_id, c.name
          ORDER BY SUM(u.cost_usd) DESC, SUM(u.request_count) DESC, 2`,
      );

      const recent = await query<RecentRequest>(
        `SELECT u.id AS "id", u.occurred_at AS "occurredAt",
                u.model_name AS "model", p.name AS "provider",
                c.name AS "customer", k.name AS "apiKey",
                u.status AS "status", u.http_status AS "httpStatus",
                u.error_message AS "errorMessage", u.latency_ms AS "latencyMs",
                u.input_tokens::text AS "inputTokens",
                u.output_tokens::text AS "outputTokens",
                u.cost_usd::text AS "costUsd"
           FROM usage_records u
           JOIN providers p ON p.id = u.provider_id AND p.organization_id = u.organization_id
           LEFT JOIN customers c ON c.id = u.customer_id AND c.organization_id = u.organization_id
           LEFT JOIN api_keys k ON k.id = u.api_key_id AND k.organization_id = u.organization_id
          WHERE ${IN_RANGE}
          ORDER BY u.occurred_at DESC, u.id
          LIMIT ${RECENT}`,
      );

      // This calendar month, whatever range is shown.
      const [month] = await query<{ spentUsd: string; forecastUsd: string }>(
        `WITH today AS (SELECT (now() AT TIME ZONE $2) AS at),
         spent AS (
           SELECT COALESCE(SUM(u.cost_usd), 0) AS total
             FROM usage_records u, today
            WHERE u.organization_id = $1
              AND u.occurred_at >= date_trunc('month', today.at) AT TIME ZONE $2
              AND u.occurred_at <= now()
         )
         SELECT spent.total::numeric(18, 8)::text AS "spentUsd",
                (spent.total / EXTRACT(DAY FROM today.at)
                  * EXTRACT(DAY FROM date_trunc('month', today.at) + interval '1 month - 1 day')
                )::numeric(18, 8)::text AS "forecastUsd"
           FROM spent, today`,
        [organizationId, timezone],
      );

      return {
        from,
        to,
        days,
        timezone,
        totals,
        month,
        daily,
        byModel,
        byCustomer,
        byKey,
        recent,
      };
    });
  }
}
