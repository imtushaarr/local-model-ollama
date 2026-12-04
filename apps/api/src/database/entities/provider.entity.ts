import { Check, Column, Entity, ForeignKey, Unique } from 'typeorm';
import { OrgOwnedEntity } from './org-owned.entity.js';
import { Organization } from './organization.entity.js';
import { PROVIDER_TYPES } from './providers.js';
import type { ProviderType } from './providers.js';
import { sqlList } from './sql.js';

export const HEALTH_STATUSES = ['unknown', 'healthy', 'unhealthy'] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];

/** A provider connection configured by an organization. */
@Entity('providers')
@ForeignKey(() => Organization, ['organizationId'], ['id'], {
  name: 'fk_providers_organization',
  onDelete: 'CASCADE',
})
@Unique('uq_providers_id_org', ['id', 'organizationId'])
@Unique('uq_providers_org_name', ['organizationId', 'name'])
@Check('ck_providers_type', `"type" IN (${sqlList(PROVIDER_TYPES)})`)
@Check(
  'ck_providers_health_status',
  `"health_status" IN (${sqlList(HEALTH_STATUSES)})`,
)
export class Provider extends OrgOwnedEntity {
  @Column({ type: 'varchar', length: 32 })
  type: ProviderType;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  /** E.g. http://127.0.0.1:11434 for a local Ollama. */
  @Column({ name: 'base_url', type: 'varchar', length: 500, nullable: true })
  baseUrl: string | null;

  /** Ciphertext only. Never store a provider key in plain text. */
  @Column({
    name: 'encrypted_credentials',
    type: 'text',
    nullable: true,
    select: false,
  })
  encryptedCredentials: string | null;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({
    name: 'health_status',
    type: 'varchar',
    length: 16,
    default: 'unknown',
  })
  healthStatus: HealthStatus;

  @Column({ name: 'last_checked_at', type: 'timestamptz', nullable: true })
  lastCheckedAt: Date | null;

  /** When models were last discovered. */
  @Column({ name: 'last_synced_at', type: 'timestamptz', nullable: true })
  lastSyncedAt: Date | null;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;
}
