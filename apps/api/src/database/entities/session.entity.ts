import { Column, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm';
import { User } from './user.entity.js';

/** A signed-in browser. */
@Entity('sessions')
@ForeignKey(() => User, ['userId'], ['id'], {
  name: 'fk_sessions_user',
  onDelete: 'CASCADE',
})
@Index('ix_sessions_user', ['userId'])
@Index('ix_sessions_expires', ['expiresAt'])
export class Session {
  /** A hash of the cookie's token: reading this table signs nobody in. */
  @PrimaryColumn({ type: 'varchar', length: 128 })
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'last_active_at', type: 'timestamptz' })
  lastActiveAt: Date;
}
