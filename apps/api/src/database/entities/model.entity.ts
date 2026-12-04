import { Check, Column, Entity, ForeignKey, Unique } from 'typeorm';
import { OrgOwnedEntity } from './org-owned.entity.js';
import { Provider } from './provider.entity.js';

export interface ProviderOptions {
  num_ctx?: number;
  keep_alive?: string;
  repeat_penalty?: number;
}

/** A model registered under a provider. Disabled until someone enables it. */
@Entity('models')
@ForeignKey(
  () => Provider,
  ['providerId', 'organizationId'],
  ['id', 'organizationId'],
  { name: 'fk_models_provider', onDelete: 'CASCADE' },
)
@Unique('uq_models_id_org', ['id', 'organizationId'])
@Unique('uq_models_id_org_provider', ['id', 'organizationId', 'providerId'])
@Unique('uq_models_org_provider_name', ['organizationId', 'providerId', 'name'])
@Check(
  'ck_models_prices',
  `"input_price_per_million_usd" >= 0 AND "output_price_per_million_usd" >= 0`,
)
export class Model extends OrgOwnedEntity {
  @Column({ name: 'provider_id', type: 'uuid' })
  providerId: string;

  /** The provider's own identifier, e.g. `qwen3.5:9b`. */
  @Column({ type: 'varchar', length: 128 })
  name: string;

  @Column({
    name: 'display_name',
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  displayName: string | null;

  @Column({ type: 'boolean', default: false })
  enabled: boolean;

  /** How the provider runs the model, e.g. Ollama's num_ctx and keep_alive. */
  @Column({ name: 'provider_options', type: 'jsonb', default: () => `'{}'` })
  providerOptions: ProviderOptions;

  // Discovery details. Providers do not always report them.
  @Column({ type: 'jsonb', default: () => `'[]'` })
  capabilities: string[];

  @Column({ name: 'context_length', type: 'integer', nullable: true })
  contextLength: number | null;

  @Column({ name: 'size_bytes', type: 'bigint', nullable: true })
  sizeBytes: string | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  // What usage is charged at. Zero for a local model unless you set a price.
  @Column({
    name: 'input_price_per_million_usd',
    type: 'numeric',
    precision: 18,
    scale: 8,
    default: 0,
  })
  inputPricePerMillionUsd: string;

  @Column({
    name: 'output_price_per_million_usd',
    type: 'numeric',
    precision: 18,
    scale: 8,
    default: 0,
  })
  outputPricePerMillionUsd: string;
}
