import { MigrationInterface, QueryRunner } from 'typeorm';

export class GatewaySchema1796375225494 implements MigrationInterface {
  name = 'GatewaySchema1796375225494';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Added by hand: TypeORM matches constraints by name and misses redefinitions.
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_customer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "uq_usage_records_dedupe"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_source"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_non_negative"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_integration"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_usage_records_org_integration"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_provider"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "uq_customers_org_id"`,
    );
    await queryRunner.query(
      `CREATE TABLE "api_keys" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "customer_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "key_prefix" character varying(16) NOT NULL, "key_hash" character(64) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE, "revoked_at" TIMESTAMP WITH TIME ZONE, "last_used_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "uq_api_keys_hash" UNIQUE ("key_hash"), CONSTRAINT "uq_api_keys_id_org_customer" UNIQUE ("id", "organization_id", "customer_id"), CONSTRAINT "uq_api_keys_id_org" UNIQUE ("id", "organization_id"), CONSTRAINT "PK_5c8a79801b44bd27b79228e1dad" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_api_keys_org_customer" ON "api_keys"  ("organization_id", "customer_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "providers" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "type" character varying(32) NOT NULL, "name" character varying(120) NOT NULL, "base_url" character varying(500), "encrypted_credentials" text, "enabled" boolean NOT NULL DEFAULT true, "health_status" character varying(16) NOT NULL DEFAULT 'unknown', "last_checked_at" TIMESTAMP WITH TIME ZONE, "last_error" text, CONSTRAINT "uq_providers_org_name" UNIQUE ("organization_id", "name"), CONSTRAINT "uq_providers_id_org" UNIQUE ("id", "organization_id"), CONSTRAINT "ck_providers_health_status" CHECK ("health_status" IN ('unknown', 'healthy', 'unhealthy')), CONSTRAINT "ck_providers_type" CHECK ("type" IN ('ollama', 'openai', 'anthropic', 'google', 'mistral', 'openrouter')), CONSTRAINT "PK_af13fc2ebf382fe0dad2e4793aa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "models" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "provider_id" uuid NOT NULL, "name" character varying(128) NOT NULL, "display_name" character varying(200), "enabled" boolean NOT NULL DEFAULT false, "capabilities" jsonb NOT NULL DEFAULT '[]', "context_length" integer, "size_bytes" bigint, "last_seen_at" TIMESTAMP WITH TIME ZONE, "input_price_per_million_usd" numeric(18,8) NOT NULL DEFAULT '0', "output_price_per_million_usd" numeric(18,8) NOT NULL DEFAULT '0', CONSTRAINT "uq_models_org_provider_name" UNIQUE ("organization_id", "provider_id", "name"), CONSTRAINT "uq_models_id_org_provider" UNIQUE ("id", "organization_id", "provider_id"), CONSTRAINT "uq_models_id_org" UNIQUE ("id", "organization_id"), CONSTRAINT "ck_models_prices" CHECK ("input_price_per_million_usd" >= 0 AND "output_price_per_million_usd" >= 0), CONSTRAINT "PK_ef9ed7160ea69013636466bf2d5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "api_key_models" ("api_key_id" uuid NOT NULL, "model_id" uuid NOT NULL, "organization_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_887db507cd4727ac3aa5b8cfe20" PRIMARY KEY ("api_key_id", "model_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "model_configs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "model_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "description" text, "parameters" jsonb NOT NULL DEFAULT '{}', "provider_options" jsonb NOT NULL DEFAULT '{}', "runtime" jsonb NOT NULL DEFAULT '{}', "enabled" boolean NOT NULL DEFAULT true, "is_default" boolean NOT NULL DEFAULT false, CONSTRAINT "uq_model_configs_org_model_name" UNIQUE ("organization_id", "model_id", "name"), CONSTRAINT "uq_model_configs_id_org_model" UNIQUE ("id", "organization_id", "model_id"), CONSTRAINT "ck_model_configs_objects" CHECK (jsonb_typeof("parameters") = 'object' AND jsonb_typeof("provider_options") = 'object' AND jsonb_typeof("runtime") = 'object'), CONSTRAINT "ck_model_configs_default_enabled" CHECK (NOT "is_default" OR "enabled"), CONSTRAINT "PK_37b8d27a688c96443f78bdb3e3c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_model_configs_default" ON "model_configs"  ("model_id") WHERE "is_default"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "integration_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "provider"`,
    );
    await queryRunner.query(`ALTER TABLE "usage_records" DROP COLUMN "model"`);
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "external_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD "type" character varying(32) NOT NULL DEFAULT 'application'`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD "enabled" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "provider_id" uuid NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "usage_records" ADD "model_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "model_config_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "api_key_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "model_name" character varying(128) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "status" character varying(16) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "http_status" smallint`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "error_message" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "latency_ms" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "request_id" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "uq_customers_org_external_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ALTER COLUMN "name" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ALTER COLUMN "external_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ALTER COLUMN "cost_usd" SET DEFAULT '0'`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_usage_records_org_api_key" ON "usage_records"  ("organization_id", "api_key_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_usage_records_org_model_time" ON "usage_records"  ("organization_id", "model_id", "occurred_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "ck_customers_type" CHECK ("type" IN ('application', 'project', 'external_consumer'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_gateway" CHECK ("source" <> 'gateway' OR ("api_key_id" IS NOT NULL AND "latency_ms" IS NOT NULL AND "request_count" = 1))`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_parents" CHECK (("model_config_id" IS NULL OR "model_id" IS NOT NULL) AND ("api_key_id" IS NULL OR "customer_id" IS NOT NULL))`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_status" CHECK ("status" IN ('success', 'error', 'timeout', 'cancelled'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "uq_customers_org_external_id" UNIQUE ("organization_id", "external_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "uq_customers_org_name" UNIQUE ("organization_id", "name")`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "uq_customers_id_org" UNIQUE ("id", "organization_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" ADD CONSTRAINT "fk_api_keys_customer" FOREIGN KEY ("customer_id", "organization_id") REFERENCES "customers"("id","organization_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "providers" ADD CONSTRAINT "fk_providers_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "models" ADD CONSTRAINT "fk_models_provider" FOREIGN KEY ("provider_id", "organization_id") REFERENCES "providers"("id","organization_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_key_models" ADD CONSTRAINT "fk_api_key_models_model" FOREIGN KEY ("model_id", "organization_id") REFERENCES "models"("id","organization_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_key_models" ADD CONSTRAINT "fk_api_key_models_api_key" FOREIGN KEY ("api_key_id", "organization_id") REFERENCES "api_keys"("id","organization_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "model_configs" ADD CONSTRAINT "fk_model_configs_model" FOREIGN KEY ("model_id", "organization_id") REFERENCES "models"("id","organization_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_api_key" FOREIGN KEY ("api_key_id", "organization_id", "customer_id") REFERENCES "api_keys"("id","organization_id","customer_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_model_config" FOREIGN KEY ("model_config_id", "organization_id", "model_id") REFERENCES "model_configs"("id","organization_id","model_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_model" FOREIGN KEY ("model_id", "organization_id", "provider_id") REFERENCES "models"("id","organization_id","provider_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_provider" FOREIGN KEY ("provider_id", "organization_id") REFERENCES "providers"("id","organization_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "uq_usage_records_dedupe" UNIQUE ("organization_id", "source", "request_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_source" CHECK ("source" IN ('gateway', 'provider'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_non_negative" CHECK ("request_count" >= 0 AND "input_tokens" >= 0 AND "output_tokens" >= 0 AND "cost_usd" >= 0 AND "latency_ms" >= 0)`,
    );
    await queryRunner.query(`DROP TABLE "integrations"`);
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_customer" FOREIGN KEY ("customer_id", "organization_id") REFERENCES "customers"("id","organization_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Added by hand: TypeORM matches constraints by name and misses redefinitions.
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_customer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "uq_usage_records_dedupe"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_source"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_non_negative"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_provider"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_model"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_model_config"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_api_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "model_configs" DROP CONSTRAINT "fk_model_configs_model"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_key_models" DROP CONSTRAINT "fk_api_key_models_api_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_key_models" DROP CONSTRAINT "fk_api_key_models_model"`,
    );
    await queryRunner.query(
      `ALTER TABLE "models" DROP CONSTRAINT "fk_models_provider"`,
    );
    await queryRunner.query(
      `ALTER TABLE "providers" DROP CONSTRAINT "fk_providers_organization"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_keys" DROP CONSTRAINT "fk_api_keys_customer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "uq_customers_id_org"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "uq_customers_org_name"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "uq_customers_org_external_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_parents"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "ck_usage_records_gateway"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "ck_customers_type"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_usage_records_org_model_time"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_usage_records_org_api_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ALTER COLUMN "cost_usd" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ALTER COLUMN "external_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ALTER COLUMN "name" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "uq_customers_org_external_id" UNIQUE ("organization_id", "external_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "request_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "latency_ms"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "error_message"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "http_status"`,
    );
    await queryRunner.query(`ALTER TABLE "usage_records" DROP COLUMN "status"`);
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "model_name"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "api_key_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "model_config_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "model_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP COLUMN "provider_id"`,
    );
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "enabled"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "type"`);
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "external_id" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "model" character varying(128) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "provider" character varying(32) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD "integration_id" uuid`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_model_configs_default"`);
    await queryRunner.query(`DROP TABLE "model_configs"`);
    await queryRunner.query(`DROP TABLE "api_key_models"`);
    await queryRunner.query(`DROP TABLE "models"`);
    await queryRunner.query(`DROP TABLE "providers"`);
    await queryRunner.query(`DROP INDEX "public"."ix_api_keys_org_customer"`);
    await queryRunner.query(`DROP TABLE "api_keys"`);
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "uq_customers_org_id" UNIQUE ("id", "organization_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_provider" CHECK (((provider)::text = ANY ((ARRAY['openai'::character varying, 'anthropic'::character varying, 'google'::character varying, 'mistral'::character varying, 'openrouter'::character varying])::text[])))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_usage_records_org_integration" ON "usage_records" USING btree ("organization_id", "integration_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "integrations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "provider" character varying(32) NOT NULL, "name" character varying(120) NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'pending', "encrypted_credentials" text, "last_synced_at" TIMESTAMP WITH TIME ZONE, "last_error" text, CONSTRAINT "uq_integrations_org_id" UNIQUE ("id", "organization_id"), CONSTRAINT "uq_integrations_org_provider_name" UNIQUE ("organization_id", "provider", "name"), CONSTRAINT "ck_integrations_status" CHECK ("status" IN ('pending', 'active', 'error', 'disabled')), CONSTRAINT "ck_integrations_provider" CHECK ("provider" IN ('openai', 'anthropic', 'google', 'mistral', 'openrouter')), CONSTRAINT "PK_9adcdc6d6f3922535361ce641e8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "integrations" ADD CONSTRAINT "fk_integrations_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "uq_usage_records_dedupe" UNIQUE ("organization_id", "source", "external_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_source" CHECK ("source" IN ('sync', 'ingest'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "ck_usage_records_non_negative" CHECK ("request_count" >= 0 AND "input_tokens" >= 0 AND "output_tokens" >= 0 AND "cost_usd" >= 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_integration" FOREIGN KEY ("integration_id", "organization_id") REFERENCES "integrations"("id","organization_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_customer" FOREIGN KEY ("customer_id", "organization_id") REFERENCES "customers"("id","organization_id")`,
    );
  }
}
