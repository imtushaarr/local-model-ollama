import { MigrationInterface, QueryRunner } from 'typeorm';

const before = `'ollama', 'openai', 'anthropic', 'google', 'mistral', 'openrouter'`;
const added = `'deepseek', 'groq', 'nvidia', 'xai', 'together', 'fireworks', 'cerebras'`;

// Written by hand: TypeORM does not notice a changed check constraint.
export class MoreProviderTypes1796450000000 implements MigrationInterface {
  name = 'MoreProviderTypes1796450000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await replaceCheck(queryRunner, `${before}, ${added}`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await replaceCheck(queryRunner, before);
  }
}

async function replaceCheck(queryRunner: QueryRunner, types: string) {
  await queryRunner.query(
    `ALTER TABLE "providers" DROP CONSTRAINT "ck_providers_type"`,
  );
  await queryRunner.query(
    `ALTER TABLE "providers" ADD CONSTRAINT "ck_providers_type" CHECK ("type" IN (${types}))`,
  );
}
