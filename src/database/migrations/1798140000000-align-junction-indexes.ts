import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * TypeORM always indexes both columns of a join table and gives no way to name
 * those indexes, so the hand-named ones from Init showed up as drift in every
 * generated migration. Rename the two that exist and add the two that were
 * missing (they also speed up "who has this role / permission").
 * IF [NOT] EXISTS keeps it safe where a generated migration already did this.
 */
export class AlignJunctionIndexes1798140000000 implements MigrationInterface {
  name = 'AlignJunctionIndexes1798140000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER INDEX IF EXISTS "IDX_role_permissions_role" RENAME TO "IDX_0cb93c5877d37e954e2aa59e52"`,
    );
    await queryRunner.query(
      `ALTER INDEX IF EXISTS "IDX_user_roles_user" RENAME TO "IDX_99b019339f52c63ae615358738"`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_d422dabc78ff74a8dab6583da0" ON "role_permissions" ("permissionsId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_13380e7efec83468d73fc37938" ON "user_roles" ("rolesId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_13380e7efec83468d73fc37938"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_d422dabc78ff74a8dab6583da0"`,
    );
    await queryRunner.query(
      `ALTER INDEX IF EXISTS "IDX_99b019339f52c63ae615358738" RENAME TO "IDX_user_roles_user"`,
    );
    await queryRunner.query(
      `ALTER INDEX IF EXISTS "IDX_0cb93c5877d37e954e2aa59e52" RENAME TO "IDX_role_permissions_role"`,
    );
  }
}
