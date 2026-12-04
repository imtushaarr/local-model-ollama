import { MigrationInterface, QueryRunner } from 'typeorm';
import { DEFAULT_ORGANIZATION_ID } from '../default-organization.js';

export class DefaultOrganization1796373973485 implements MigrationInterface {
  name = 'DefaultOrganization1796373973485';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO "organizations" ("id", "name") VALUES ($1, $2)`,
      [DEFAULT_ORGANIZATION_ID, 'Exorai'],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "organizations" WHERE "id" = $1`, [
      DEFAULT_ORGANIZATION_ID,
    ]);
  }
}
