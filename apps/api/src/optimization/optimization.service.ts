import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ApiKeysService } from '../api-keys/api-keys.service.js';
import { ModelsService } from '../models/models.service.js';
import { advise } from './advice.js';
import type { ModelUse } from './advice.js';

export const DAYS = 30;

/** Works out advice when asked, from recent usage and the prices as they are. */
@Injectable()
export class OptimizationService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly keys: ApiKeysService,
    private readonly models: ModelsService,
  ) {}

  async get(organizationId: string) {
    const [models, keys, usage] = await Promise.all([
      this.models.list(organizationId),
      this.keys.list(organizationId),
      this.usage(organizationId),
    ]);
    return { days: DAYS, ...advise(models, keys, usage) };
  }

  private async usage(organizationId: string) {
    const rows = await this.dataSource.query<Record<keyof ModelUse, string>[]>(
      `SELECT k.series_id AS "seriesId", u.model_id AS "modelId",
              SUM(u.request_count) AS "requests",
              SUM(u.input_tokens) AS "inputTokens",
              SUM(u.output_tokens) AS "outputTokens",
              MAX(u.input_tokens) AS "largestInput",
              COALESCE(SUM(u.latency_ms), 0) AS "milliseconds"
         FROM usage_records u
         JOIN api_keys k ON k.id = u.api_key_id AND k.organization_id = u.organization_id
        WHERE u.organization_id = $1 AND u.status = 'success' AND u.model_id IS NOT NULL
          AND u.occurred_at > now() - make_interval(days => $2)
        GROUP BY k.series_id, u.model_id`,
      [organizationId, DAYS],
    );
    return rows.map((row) => ({
      seriesId: row.seriesId,
      modelId: row.modelId,
      requests: Number(row.requests),
      inputTokens: Number(row.inputTokens),
      outputTokens: Number(row.outputTokens),
      largestInput: Number(row.largestInput),
      milliseconds: Number(row.milliseconds),
    }));
  }
}
