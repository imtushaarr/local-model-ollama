import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProviderLastSynced1796375583276 implements MigrationInterface {
  name = 'ProviderLastSynced1796375583276';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "providers" ADD "last_synced_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "providers" DROP COLUMN "last_synced_at"`,
    );
  }
}
