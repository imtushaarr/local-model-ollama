import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1796373973484 implements MigrationInterface {
  name = 'InitialSchema1796373973484';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "organizations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying(120) NOT NULL, CONSTRAINT "PK_6b031fcd0863e3f6b44230163f9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "alerts" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "type" character varying(16) NOT NULL, "period" character varying(16) NOT NULL, "threshold_usd" numeric(18,8), "enabled" boolean NOT NULL DEFAULT true, "last_triggered_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "ck_alerts_budget_threshold" CHECK ("type" <> 'budget' OR ("threshold_usd" IS NOT NULL AND "threshold_usd" > 0)), CONSTRAINT "ck_alerts_period" CHECK ("period" IN ('daily', 'weekly', 'monthly')), CONSTRAINT "ck_alerts_type" CHECK ("type" IN ('budget', 'anomaly')), CONSTRAINT "PK_60f895662df096bfcdfab7f4b96" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_alerts_organization" ON "alerts"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "customers" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "external_id" character varying(255) NOT NULL, "name" character varying(200), CONSTRAINT "uq_customers_org_id" UNIQUE ("id", "organization_id"), CONSTRAINT "uq_customers_org_external_id" UNIQUE ("organization_id", "external_id"), CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "integrations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "provider" character varying(32) NOT NULL, "name" character varying(120) NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'pending', "encrypted_credentials" text, "last_synced_at" TIMESTAMP WITH TIME ZONE, "last_error" text, CONSTRAINT "uq_integrations_org_id" UNIQUE ("id", "organization_id"), CONSTRAINT "uq_integrations_org_provider_name" UNIQUE ("organization_id", "provider", "name"), CONSTRAINT "ck_integrations_status" CHECK ("status" IN ('pending', 'active', 'error', 'disabled')), CONSTRAINT "ck_integrations_provider" CHECK ("provider" IN ('openai', 'anthropic', 'google', 'mistral', 'openrouter')), CONSTRAINT "PK_9adcdc6d6f3922535361ce641e8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "usage_records" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "organization_id" uuid NOT NULL, "integration_id" uuid, "customer_id" uuid, "provider" character varying(32) NOT NULL, "model" character varying(128) NOT NULL, "source" character varying(16) NOT NULL, "external_id" character varying(255), "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL, "request_count" integer NOT NULL DEFAULT '1', "input_tokens" bigint NOT NULL DEFAULT '0', "output_tokens" bigint NOT NULL DEFAULT '0', "cost_usd" numeric(18,8) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "uq_usage_records_dedupe" UNIQUE ("organization_id", "source", "external_id"), CONSTRAINT "ck_usage_records_non_negative" CHECK ("request_count" >= 0 AND "input_tokens" >= 0 AND "output_tokens" >= 0 AND "cost_usd" >= 0), CONSTRAINT "ck_usage_records_source" CHECK ("source" IN ('sync', 'ingest')), CONSTRAINT "ck_usage_records_provider" CHECK ("provider" IN ('openai', 'anthropic', 'google', 'mistral', 'openrouter')), CONSTRAINT "PK_e511cf9f7dc53851569f87467a5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_usage_records_org_integration" ON "usage_records"  ("organization_id", "integration_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_usage_records_org_customer_time" ON "usage_records"  ("organization_id", "customer_id", "occurred_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_usage_records_org_time" ON "usage_records"  ("organization_id", "occurred_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" ADD CONSTRAINT "fk_alerts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "fk_customers_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "integrations" ADD CONSTRAINT "fk_integrations_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_integration" FOREIGN KEY ("integration_id", "organization_id") REFERENCES "integrations"("id","organization_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" ADD CONSTRAINT "fk_usage_records_customer" FOREIGN KEY ("customer_id", "organization_id") REFERENCES "customers"("id","organization_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_customer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_integration"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_records" DROP CONSTRAINT "fk_usage_records_organization"`,
    );
    await queryRunner.query(
      `ALTER TABLE "integrations" DROP CONSTRAINT "fk_integrations_organization"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "fk_customers_organization"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" DROP CONSTRAINT "fk_alerts_organization"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_usage_records_org_time"`);
    await queryRunner.query(
      `DROP INDEX "public"."ix_usage_records_org_customer_time"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_usage_records_org_integration"`,
    );
    await queryRunner.query(`DROP TABLE "usage_records"`);
    await queryRunner.query(`DROP TABLE "integrations"`);
    await queryRunner.query(`DROP TABLE "customers"`);
    await queryRunner.query(`DROP INDEX "public"."ix_alerts_organization"`);
    await queryRunner.query(`DROP TABLE "alerts"`);
    await queryRunner.query(`DROP TABLE "organizations"`);
  }
}
