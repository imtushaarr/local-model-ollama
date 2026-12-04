import { Column, Entity } from 'typeorm';
import { BaseEntity } from './base.entity.js';

@Entity('organizations')
export class Organization extends BaseEntity {
  @Column({ type: 'varchar', length: 120 })
  name: string;
}
