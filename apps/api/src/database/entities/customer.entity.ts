import { Check, Column, Entity, ForeignKey, Unique } from 'typeorm';
import { OrgOwnedEntity } from './org-owned.entity.js';
import { Organization } from './organization.entity.js';
import { sqlList } from './sql.js';

export const CUSTOMER_TYPES = [
  'application',
  'project',
  'external_consumer',
] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export const AUDIENCES = ['internal', 'external', 'personal'] as const;
export type Audience = (typeof AUDIENCES)[number];

/** Whoever the organization serves and tracks usage for. */
@Entity('customers')
@ForeignKey(() => Organization, ['organizationId'], ['id'], {
  name: 'fk_customers_organization',
  onDelete: 'CASCADE',
})
@Unique('uq_customers_id_org', ['id', 'organizationId'])
@Unique('uq_customers_org_name', ['organizationId', 'name'])
@Unique('uq_customers_org_external_id', ['organizationId', 'externalId'])
@Check('ck_customers_type', `"type" IN (${sqlList(CUSTOMER_TYPES)})`)
@Check('ck_customers_audience', `"audience" IN (${sqlList(AUDIENCES)})`)
export class Customer extends OrgOwnedEntity {
  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 32, default: 'application' })
  type: CustomerType;

  /** Whom it is for: your organization, someone outside it, or yourself. */
  @Column({ type: 'varchar', length: 16, default: 'internal' })
  audience: Audience;

  /** Optional identifier from the organization's own system. */
  @Column({ name: 'external_id', type: 'varchar', length: 255, nullable: true })
  externalId: string | null;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;
}
