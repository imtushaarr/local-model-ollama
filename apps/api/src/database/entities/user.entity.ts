import { Column, Entity, ForeignKey, Index, Unique } from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { Organization } from './organization.entity.js';

/** An account. It sees the data of its organization and no other. */
@Entity('users')
@ForeignKey(() => Organization, ['organizationId'], ['id'], {
  name: 'fk_users_organization',
  onDelete: 'CASCADE',
})
@Unique('uq_users_email', ['email'])
@Index('ix_users_organization', ['organizationId'])
export class User extends BaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  /** Stored in lower case. */
  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ name: 'password_hash', type: 'text' })
  passwordHash: string;
}
