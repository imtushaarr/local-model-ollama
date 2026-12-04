import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import type { Relation } from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { Organization } from './organization.entity.js';
import { sqlList } from './sql.js';

export const ALERT_TYPES = ['budget', 'anomaly'] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export const ALERT_PERIODS = ['daily', 'weekly', 'monthly'] as const;
export type AlertPeriod = (typeof ALERT_PERIODS)[number];

@Entity('alerts')
@Index('ix_alerts_organization', ['organizationId'])
@Check('ck_alerts_type', `"type" IN (${sqlList(ALERT_TYPES)})`)
@Check('ck_alerts_period', `"period" IN (${sqlList(ALERT_PERIODS)})`)
@Check(
  'ck_alerts_budget_threshold',
  `"type" <> 'budget' OR ("threshold_usd" IS NOT NULL AND "threshold_usd" > 0)`,
)
export class Alert extends BaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'organization_id',
    foreignKeyConstraintName: 'fk_alerts_organization',
  })
  organization: Relation<Organization>;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 16 })
  type: AlertType;

  @Column({ type: 'varchar', length: 16 })
  period: AlertPeriod;

  @Column({
    name: 'threshold_usd',
    type: 'numeric',
    precision: 18,
    scale: 8,
    nullable: true,
  })
  thresholdUsd: string | null;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ name: 'last_triggered_at', type: 'timestamptz', nullable: true })
  lastTriggeredAt: Date | null;
}
