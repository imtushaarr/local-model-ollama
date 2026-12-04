import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { toCsv } from './csv.js';
import type { Cell } from './csv.js';
import type { ExportQuery } from './export.schemas.js';

/** A file is built in memory, and is refused rather than cut short. */
export const MAX_ROWS = 100_000;

const FROM = `
  FROM usage_records u
  JOIN providers p ON p.id = u.provider_id AND p.organization_id = u.organization_id
  LEFT JOIN customers c ON c.id = u.customer_id AND c.organization_id = u.organization_id
  LEFT JOIN api_keys k ON k.id = u.api_key_id AND k.organization_id = u.organization_id
 WHERE u.organization_id = $1
   AND u.occurred_at >= $3::date::timestamp AT TIME ZONE $2
   AND u.occurred_at < ($4::date + 1)::timestamp AT TIME ZONE $2
   AND ($5::uuid IS NULL OR u.customer_id = $5)
   AND ($6::uuid IS NULL OR k.series_id = $6)`;

@Injectable()
export class ExportService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async csv(organizationId: string, query: ExportQuery) {
    const { contents, from, to, timezone } = query;
    const parameters = [
      organizationId,
      timezone,
      from,
      to,
      query.customerId ?? null,
      query.keySeriesId ?? null,
    ];
    const { header, sql } =
      contents === 'summary' ? summary() : requests(timezone);
    const rows = await this.dataSource.query<Record<string, Cell>[]>(
      `${sql} LIMIT ${MAX_ROWS + 1}`,
      parameters,
    );
    if (rows.length > MAX_ROWS) {
      throw new BadRequestException(
        `More than ${MAX_ROWS.toLocaleString('en-US')} lines. Choose fewer days, one customer or one key.`,
      );
    }
    return {
      rows: rows.length,
      // Columns are selected in the order of the header.
      csv: toCsv(
        header,
        rows.map((row) => Object.values(row)),
      ),
    };
  }
}

/** One line for each customer, key and model. */
function summary() {
  return {
    header: [
      'from',
      'to',
      'customer',
      'customer_external_id',
      'api_key',
      'provider',
      'model',
      'requests',
      'failed_requests',
      'input_tokens',
      'output_tokens',
      'cost_usd',
    ],
    sql: `
      SELECT $3::date::text AS "from", $4::date::text AS "to",
             c.name AS "customer", c.external_id AS "externalId",
             (array_agg(k.name ORDER BY k.created_at DESC))[1] AS "key",
             p.name AS "provider", u.model_name AS "model",
             SUM(u.request_count)::int AS "requests",
             COALESCE(SUM(u.request_count) FILTER (WHERE u.status IN ('error', 'timeout')), 0)::int AS "failed",
             SUM(u.input_tokens)::text AS "input",
             SUM(u.output_tokens)::text AS "output",
             SUM(u.cost_usd)::numeric(18, 8)::text AS "cost"
      ${FROM}
      GROUP BY c.id, c.name, c.external_id, k.series_id, p.id, p.name, u.model_name
      ORDER BY c.name, 5, p.name, u.model_name`,
  };
}

/** Everything recorded about each request. Prompts and replies never are. */
function requests(timezone: string) {
  return {
    header: [
      `time (${timezone})`,
      'request_id',
      'customer',
      'customer_external_id',
      'api_key',
      'key_prefix',
      'provider',
      'model',
      'status',
      'http_status',
      'input_tokens',
      'output_tokens',
      'cost_usd',
      'response_ms',
      'error',
    ],
    sql: `
      SELECT to_char(u.occurred_at AT TIME ZONE $2, 'YYYY-MM-DD HH24:MI:SS') AS "time",
             u.request_id AS "requestId",
             c.name AS "customer", c.external_id AS "externalId",
             k.name AS "key", k.key_prefix AS "prefix",
             p.name AS "provider", u.model_name AS "model",
             u.status AS "status", u.http_status AS "httpStatus",
             u.input_tokens::text AS "input", u.output_tokens::text AS "output",
             u.cost_usd::text AS "cost", u.latency_ms AS "latency",
             u.error_message AS "error"
      ${FROM}
      ORDER BY u.occurred_at, u.id`,
  };
}
