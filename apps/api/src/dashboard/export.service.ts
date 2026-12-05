import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { toCsv } from './csv.js';
import type { Cell } from './csv.js';
import type { ExportQuery, ReportQuery } from './export.schemas.js';
import { toDollars, toUnits } from '../gateway/cost.js';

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
    const { header, sql } =
      query.contents === 'summary' ? summary() : requests(query.timezone);
    const rows = await this.select<Record<string, Cell>>(
      sql,
      organizationId,
      query,
    );
    return {
      rows: rows.length,
      // Columns are selected in the order of the header.
      csv: toCsv(
        header,
        rows.map((row) => Object.values(row)),
      ),
    };
  }

  /** The summary as data, for a page to be printed or saved as PDF. */
  async report(organizationId: string, query: ReportQuery) {
    const [organization, customer, key, lines] = await Promise.all([
      this.name(
        `SELECT name FROM organizations WHERE id = $1`,
        [organizationId],
        'Organization',
      ),
      query.customerId
        ? this.name(
            `SELECT name FROM customers WHERE organization_id = $1 AND id = $2`,
            [organizationId, query.customerId],
            'Customer',
          )
        : null,
      query.keySeriesId
        ? this.name(
            `SELECT name FROM api_keys WHERE organization_id = $1 AND series_id = $2
              ORDER BY created_at DESC LIMIT 1`,
            [organizationId, query.keySeriesId],
            'API key',
          )
        : null,
      this.select<ReportLine>(summary().sql, organizationId, query),
    ]);
    const total = (read: (line: ReportLine) => string | number) =>
      lines.reduce((sum, line) => sum + Number(read(line)), 0);
    return {
      organization,
      customer,
      apiKey: key,
      from: query.from,
      to: query.to,
      timezone: query.timezone,
      lines,
      totals: {
        requests: total((line) => line.requests),
        failed: total((line) => line.failed),
        inputTokens: total((line) => line.input),
        outputTokens: total((line) => line.output),
        // Added in whole units, so the total is exactly the sum of the lines.
        costUsd: toDollars(
          lines.reduce((sum, line) => sum + toUnits(line.cost), 0n),
        ),
      },
    };
  }

  private async select<T>(
    sql: string,
    organizationId: string,
    query: ReportQuery,
  ) {
    const rows = await this.dataSource.query<T[]>(
      `${sql} LIMIT ${MAX_ROWS + 1}`,
      [
        organizationId,
        query.timezone,
        query.from,
        query.to,
        query.customerId ?? null,
        query.keySeriesId ?? null,
      ],
    );
    if (rows.length > MAX_ROWS) {
      throw new BadRequestException(
        `More than ${MAX_ROWS.toLocaleString('en-US')} lines. Choose fewer days, one customer or one key.`,
      );
    }
    return rows;
  }

  private async name(sql: string, parameters: string[], what: string) {
    const [found] = await this.dataSource.query<{ name: string }[]>(
      sql,
      parameters,
    );
    if (!found) throw new NotFoundException(`${what} not found`);
    return found.name;
  }
}

export interface ReportLine {
  customer: string | null;
  key: string | null;
  provider: string;
  model: string;
  requests: number;
  failed: number;
  input: string;
  output: string;
  cost: string;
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
