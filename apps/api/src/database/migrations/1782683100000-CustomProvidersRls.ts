import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hand-authored, the sanctioned exception: RLS, which TypeORM does not generate.
 * Runs after CreateCustomProviders (later timestamp).
 *
 * Enables owner RLS on custom_providers so each row is restricted to
 * `user_id = auth.uid()`. The denormalized user_id makes the policy join-free, and
 * the GRANT is to the `authenticated` role the API runs as under SET LOCAL ROLE.
 * This is what actually stops one user reading another's base URL or encrypted key.
 */
export class CustomProvidersRls1782683100000 implements MigrationInterface {
  name = 'CustomProvidersRls1782683100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "custom_providers" ENABLE ROW LEVEL SECURITY`);
    await queryRunner.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON "custom_providers" TO authenticated`,
    );
    await queryRunner.query(`
      CREATE POLICY custom_providers_owner ON "custom_providers"
        TO authenticated
        USING (user_id = auth.uid())
        WITH CHECK (user_id = auth.uid())
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP POLICY IF EXISTS custom_providers_owner ON "custom_providers"`);
    await queryRunner.query(
      `REVOKE SELECT, INSERT, UPDATE, DELETE ON "custom_providers" FROM authenticated`,
    );
    await queryRunner.query(`ALTER TABLE "custom_providers" DISABLE ROW LEVEL SECURITY`);
  }
}
