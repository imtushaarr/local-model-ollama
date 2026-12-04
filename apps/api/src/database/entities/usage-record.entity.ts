import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { ApiKey } from './api-key.entity.js';
import { Customer } from './customer.entity.js';
import { Model } from './model.entity.js';
import { Organization } from './organization.entity.js';
import { Provider } from './provider.entity.js';
import { sqlList } from './sql.js';

/** `gateway`: a request routed by Exorai. `provider`: pulled from a provider. */
export const USAGE_SOURCES = ['gateway', 'provider'] as const;
export type UsageSource = (typeof USAGE_SOURCES)[number];

export const USAGE_STATUSES = [
  'success',
  'error',
  'timeout',
  'cancelled',
] as const;
export type UsageStatus = (typeof USAGE_STATUSES)[number];

/**
 * Request metadata only: prompts and responses are never stored.
 * References use NO ACTION so history is not lost when something is removed.
 */
@Entity('usage_records')
@ForeignKey(() => Organization, ['organizationId'], ['id'], {
  name: 'fk_usage_records_organization',
  onDelete: 'CASCADE',
})
@ForeignKey(
  () => Provider,
  ['providerId', 'organizationId'],
  ['id', 'organizationId'],
  { name: 'fk_usage_records_provider' },
)
@ForeignKey(
  () => Model,
  ['modelId', 'organizationId', 'providerId'],
  ['id', 'organizationId', 'providerId'],
  { name: 'fk_usage_records_model' },
)
@ForeignKey(
  () => Customer,
  ['customerId', 'organizationId'],
  ['id', 'organizationId'],
  { name: 'fk_usage_records_customer' },
)
@ForeignKey(
  () => ApiKey,
  ['apiKeyId', 'organizationId', 'customerId'],
  ['id', 'organizationId', 'customerId'],
  { name: 'fk_usage_records_api_key' },
)
// Stops retries from counting twice. Rows without a request_id are not deduplicated.
@Unique('uq_usage_records_dedupe', ['organizationId', 'source', 'requestId'])
@Index('ix_usage_records_org_time', ['organizationId', 'occurredAt'])
@Index('ix_usage_records_org_customer_time', [
  'organizationId',
  'customerId',
  'occurredAt',
])
@Index('ix_usage_records_org_model_time', [
  'organizationId',
  'modelId',
  'occurredAt',
])
@Index('ix_usage_records_org_api_key', ['organizationId', 'apiKeyId'])
@Check('ck_usage_records_source', `"source" IN (${sqlList(USAGE_SOURCES)})`)
@Check('ck_usage_records_status', `"status" IN (${sqlList(USAGE_STATUSES)})`)
@Check(
  'ck_usage_records_non_negative',
  `"request_count" >= 0 AND "input_tokens" >= 0 AND "output_tokens" >= 0 AND "cost_usd" >= 0 AND "latency_ms" >= 0`,
)
// Composite foreign keys are skipped when a column is null, so require parents.
@Check(
  'ck_usage_records_key_parent',
  `"api_key_id" IS NULL OR "customer_id" IS NOT NULL`,
)
@Check(
  'ck_usage_records_gateway',
  `"source" <> 'gateway' OR ("api_key_id" IS NOT NULL AND "latency_ms" IS NOT NULL AND "request_count" = 1)`,
)
export class UsageRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'provider_id', type: 'uuid' })
  providerId: string;

  @Column({ name: 'model_id', type: 'uuid', nullable: true })
  modelId: string | null;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  @Column({ name: 'api_key_id', type: 'uuid', nullable: true })
  apiKeyId: string | null;

  /** Kept as text too: provider data may name a model that is not registered. */
  @Column({ name: 'model_name', type: 'varchar', length: 128 })
  modelName: string;

  @Column({ type: 'varchar', length: 16 })
  source: UsageSource;

  @Column({ type: 'varchar', length: 16 })
  status: UsageStatus;

  @Column({ name: 'http_status', type: 'smallint', nullable: true })
  httpStatus: number | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string | null;

  @Column({ name: 'latency_ms', type: 'integer', nullable: true })
  latencyMs: number | null;

  @Column({ name: 'request_id', type: 'varchar', length: 255, nullable: true })
  requestId: string | null;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @Column({ name: 'request_count', type: 'integer', default: 1 })
  requestCount: number;

  // bigint and numeric arrive as strings, so no precision is lost.
  @Column({ name: 'input_tokens', type: 'bigint', default: 0 })
  inputTokens: string;

  @Column({ name: 'output_tokens', type: 'bigint', default: 0 })
  outputTokens: string;

  @Column({
    name: 'cost_usd',
    type: 'numeric',
    precision: 18,
    scale: 8,
    default: 0,
  })
  costUsd: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
