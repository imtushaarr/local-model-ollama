import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ApiKeysService } from '../api-keys/api-keys.service.js';
import { Alert } from '../database/entities/alert.entity.js';
import type { CreateBudget, UpdateBudget } from './alert.schemas.js';
import { budgetStatus, warningsFor } from './warnings.js';
import type { BudgetState, Failures } from './warnings.js';

/**
 * Warnings are worked out when asked for, from the keys and usage as they are:
 * nothing runs in the background, and a warning goes once its cause does.
 */
@Injectable()
export class AlertsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly keys: ApiKeysService,
  ) {}

  async overview(organizationId: string, timezone: string) {
    const [keys, failures, budgets] = await Promise.all([
      this.keys.list(organizationId),
      this.recentFailures(organizationId),
      this.budgets(organizationId, timezone),
    ]);
    return {
      warnings: warningsFor(keys, failures, budgets),
      budgets: budgets.map((budget) => ({
        ...budget,
        status: budgetStatus(budget),
      })),
    };
  }

  async create(organizationId: string, input: CreateBudget) {
    const { id } = await this.dataSource.manager.save(
      this.dataSource.manager.create(Alert, {
        ...input,
        organizationId,
        type: 'budget',
      }),
    );
    return { id };
  }

  async update(organizationId: string, id: string, changes: UpdateBudget) {
    await this.require(organizationId, id);
    if (Object.keys(changes).length) {
      await this.dataSource.manager.update(
        Alert,
        { id, organizationId },
        changes,
      );
    }
    return { id };
  }

  async remove(organizationId: string, id: string) {
    await this.require(organizationId, id);
    await this.dataSource.manager.delete(Alert, { id, organizationId });
  }

  private async require(organizationId: string, id: string) {
    const found = await this.dataSource.manager.existsBy(Alert, {
      id,
      organizationId,
      type: 'budget',
    });
    if (!found) throw new NotFoundException('Budget not found');
  }

  /** Spending of the organization in each budget's current day, week or month. */
  private budgets(organizationId: string, timezone: string) {
    return this.dataSource.query<BudgetState[]>(
      `SELECT a.id AS "id", a.name AS "name", a.period AS "period",
              a.threshold_usd::text AS "thresholdUsd", a.enabled AS "enabled",
              (SELECT COALESCE(SUM(u.cost_usd), 0)::numeric(18, 8)::text
                 FROM usage_records u
                WHERE u.organization_id = a.organization_id
                  AND u.occurred_at >= date_trunc(
                        CASE a.period WHEN 'daily' THEN 'day' WHEN 'weekly' THEN 'week' ELSE 'month' END,
                        now() AT TIME ZONE $2) AT TIME ZONE $2
                  AND u.occurred_at <= now()) AS "spentUsd"
         FROM alerts a
        WHERE a.organization_id = $1 AND a.type = 'budget'
        ORDER BY a.created_at, a.id`,
      [organizationId, timezone],
    );
  }

  private recentFailures(organizationId: string) {
    return this.dataSource.query<Failures[]>(
      `SELECT k.series_id AS "seriesId",
              SUM(u.request_count)::int AS "requests",
              COALESCE(SUM(u.request_count) FILTER (WHERE u.status IN ('error', 'timeout')), 0)::int AS "failed",
              (array_agg(u.error_message ORDER BY u.occurred_at DESC)
                 FILTER (WHERE u.status IN ('error', 'timeout')))[1] AS "lastError"
         FROM usage_records u
         JOIN api_keys k ON k.id = u.api_key_id AND k.organization_id = u.organization_id
        WHERE u.organization_id = $1 AND u.occurred_at > now() - interval '24 hours'
        GROUP BY k.series_id`,
      [organizationId],
    );
  }
}
