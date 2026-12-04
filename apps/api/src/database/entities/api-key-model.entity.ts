import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  PrimaryColumn,
} from 'typeorm';
import { ApiKey } from './api-key.entity.js';
import { Model } from './model.entity.js';

/** Models a key may call. A key with no rows here may call none. */
@Entity('api_key_models')
@Check(
  'ck_api_key_models_prices',
  `"input_price_per_million_usd" >= 0 AND "output_price_per_million_usd" >= 0`,
)
@ForeignKey(
  () => ApiKey,
  ['apiKeyId', 'organizationId'],
  ['id', 'organizationId'],
  { name: 'fk_api_key_models_api_key', onDelete: 'CASCADE' },
)
@ForeignKey(
  () => Model,
  ['modelId', 'organizationId'],
  ['id', 'organizationId'],
  { name: 'fk_api_key_models_model', onDelete: 'CASCADE' },
)
export class ApiKeyModel {
  @PrimaryColumn({ name: 'api_key_id', type: 'uuid' })
  apiKeyId: string;

  @PrimaryColumn({ name: 'model_id', type: 'uuid' })
  modelId: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  // What this key is charged. null means the model's own price.
  @Column({
    name: 'input_price_per_million_usd',
    type: 'numeric',
    precision: 18,
    scale: 8,
    nullable: true,
  })
  inputPricePerMillionUsd: string | null;

  @Column({
    name: 'output_price_per_million_usd',
    type: 'numeric',
    precision: 18,
    scale: 8,
    nullable: true,
  })
  outputPricePerMillionUsd: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
