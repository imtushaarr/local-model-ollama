import {
  Check,
  Column,
  Entity,
  ForeignKey,
  Generated,
  Index,
  Unique,
} from 'typeorm';
import type { KeySettings } from './api-key.settings.js';
import { Customer } from './customer.entity.js';
import { OrgOwnedEntity } from './org-owned.entity.js';

/** An Exorai-issued key. Only its hash is stored. */
@Entity('api_keys')
@ForeignKey(
  () => Customer,
  ['customerId', 'organizationId'],
  ['id', 'organizationId'],
  { name: 'fk_api_keys_customer', onDelete: 'CASCADE' },
)
@Unique('uq_api_keys_id_org', ['id', 'organizationId'])
@Unique('uq_api_keys_id_org_customer', ['id', 'organizationId', 'customerId'])
@Unique('uq_api_keys_hash', ['keyHash'])
@Index('ix_api_keys_org_customer', ['organizationId', 'customerId'])
@Index('ix_api_keys_org_series', ['organizationId', 'seriesId'])
@Check(
  'ck_api_keys_limits',
  `"credit_limit_usd" >= 0 AND "requests_per_minute" > 0`,
)
@Check('ck_api_keys_settings', `jsonb_typeof("settings") = 'object'`)
export class ApiKey extends OrgOwnedEntity {
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  /** The first characters of the key, to recognise it in lists. */
  @Column({ name: 'key_prefix', type: 'varchar', length: 16 })
  keyPrefix: string;

  /** SHA-256 of the full key, in hex. */
  @Column({
    name: 'key_hash',
    type: 'char',
    length: 64,
    select: false,
  })
  keyHash: string;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt: Date | null;

  /** False while paused. Unlike revoking, this can be undone. */
  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  /** How requests made with this key are run. */
  @Column({ type: 'jsonb', default: () => `'{}'` })
  settings: KeySettings;

  /** The most this key may ever spend. null means no limit. */
  @Column({
    name: 'credit_limit_usd',
    type: 'numeric',
    precision: 18,
    scale: 8,
    nullable: true,
  })
  creditLimitUsd: string | null;

  @Column({ name: 'requests_per_minute', type: 'integer', nullable: true })
  requestsPerMinute: number | null;

  /** Shared by a key and its replacements, so spending carries over. */
  @Column({ name: 'series_id', type: 'uuid' })
  @Generated('uuid')
  seriesId: string;
}
