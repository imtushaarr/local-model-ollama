import { MigrationInterface, QueryRunner } from 'typeorm';

// Edited by hand: moves data across and drops model_configs, which TypeORM
// would leave behind. Rolling back recreates that table empty.
export class ApiKeyControls1796382407156 implements MigrationInterface {
  name = 'ApiKeyControls1796382407156';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_model_config"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_parents"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "model_config_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD "audience" character varying(16) NOT NULL DEFAULT 'internal'`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" ADD "enabled" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" ADD "settings" jsonb NOT NULL DEFAULT '{}'`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" ADD "credit_limit_usd" numeric(18,8)`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" ADD "requests_per_minute" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" ADD "series_id" uuid NOT NULL DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "models" ADD "provider_options" jsonb NOT NULL DEFAULT '{}'`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_key_models" ADD "input_price_per_million_usd" numeric(18,8)`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_key_models" ADD "output_price_per_million_usd" numeric(18,8)`,
    );
    await queryRunner.query(
      `UPDATE "customers" SET "audience" = 'external' WHERE "type" = 'external_consumer'`,
    );
    // Keep each model's machine settings from its default configuration.
    await queryRunner.query(
      `UPDATE "models" m SET "provider_options" = (SELECT coalesce(jsonb_object_agg(o.key, o.value), '{}') FROM jsonb_each(c."provider_options") o WHERE o.key IN ('num_ctx', 'keep_alive', 'repeat_penalty')) FROM "model_configs" c WHERE c."model_id" = m."id" AND c."is_default"`,
    );
    await queryRunner.query(`DROP TABLE "model_configs"`);
    await queryRunner.query(
      `CREATE INDEX "ix_api_keys_org_series" ON "api_keys"  ("organization_id", "series_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "ck_customers_audience" CHECK ("audience" IN ('internal', 'external', 'personal'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" ADD CONSTRAINT "ck_api_keys_settings" CHECK (jsonb_typeof("settings") = 'object')`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" ADD CONSTRAINT "ck_api_keys_limits" CHECK ("credit_limit_usd" >= 0 AND "requests_per_minute" > 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_key_models" ADD CONSTRAINT "ck_api_key_models_prices" CHECK ("input_price_per_million_usd" >= 0 AND "output_price_per_million_usd" >= 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_key_parent" CHECK ("api_key_id" IS NULL OR "customer_id" IS NOT NULL)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_key_parent"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_key_models" DROP CONSTRAINT "ck_api_key_models_prices"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" DROP CONSTRAINT "ck_api_keys_limits"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" DROP CONSTRAINT "ck_api_keys_settings"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "ck_customers_audience"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_api_keys_org_series"`);
    await queryRunner.query(
      `ALTER TABLE "api_key_models" DROP COLUMN "output_price_per_million_usd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_key_models" DROP COLUMN "input_price_per_million_usd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "models" DROP COLUMN "provider_options"`,
    );
    await queryRunner.query(`ALTER TABLE "api_keys" DROP COLUMN "series_id"`);
    await queryRunner.query(
      `ALTER TABLE "api_keys" DROP COLUMN "requests_per_minute"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" DROP COLUMN "credit_limit_usd"`,
    );
    await queryRunner.query(`ALTER TABLE "api_keys" DROP COLUMN "settings"`);
    await queryRunner.query(`ALTER TABLE "api_keys" DROP COLUMN "enabled"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "audience"`);
    await queryRunner.query(
      `CREATE TABLE "model_configs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "model_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "description" text, "parameters" jsonb NOT NULL DEFAULT '{}', "provider_options" jsonb NOT NULL DEFAULT '{}', "runtime" jsonb NOT NULL DEFAULT '{}', "enabled" boolean NOT NULL DEFAULT true, "is_default" boolean NOT NULL DEFAULT false, CONSTRAINT "uq_model_configs_org_model_name" UNIQUE ("organization_id", "model_id", "name"), CONSTRAINT "uq_model_configs_id_org_model" UNIQUE ("id", "organization_id", "model_id"), CONSTRAINT "ck_model_configs_objects" CHECK (jsonb_typeof("parameters") = 'object' AND jsonb_typeof("provider_options") = 'object' AND jsonb_typeof("runtime") = 'object'), CONSTRAINT "ck_model_configs_default_enabled" CHECK (NOT "is_default" OR "enabled"), CONSTRAINT "PK_37b8d27a688c96443f78bdb3e3c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_model_configs_default" ON "model_configs"  ("model_id") WHERE "is_default"`,
    );
    await queryRunner.query(
      `ALTER TABLE "model_configs" ADD CONSTRAINT "fk_model_configs_model" FOREIGN KEY ("model_id", "organization_id") REFERENCES "models"("id","organization_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "model_config_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_parents" CHECK ((((model_config_id IS NULL) OR (model_id IS NOT NULL)) AND ((api_key_id IS NULL) OR (customer_id IS NOT NULL))))`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_model_config" FOREIGN KEY ("model_config_id", "organization_id", "model_id") REFERENCES "model_configs"("id","organization_id","model_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }
}
