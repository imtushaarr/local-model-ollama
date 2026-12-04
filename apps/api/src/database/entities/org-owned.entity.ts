import { Column } from 'typeorm';
import { BaseEntity } from './base.entity.js';

/**
 * A row belonging to one organization. References between such rows use
 * composite foreign keys that include organization_id, so the database itself
 * rejects links across organizations.
 */
export abstract class OrgOwnedEntity extends BaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;
}
