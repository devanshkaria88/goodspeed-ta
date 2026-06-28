import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hand-authored, the sanctioned exception: TypeORM cannot express RLS.
 *
 * Enables row-level security on `documents` and restricts every row to its owner
 * via Supabase's native auth.uid(). The API runs each request as the
 * `authenticated` role with request.jwt.claims set (see RlsInterceptor), so this
 * policy is what actually enforces per-user isolation. Runs after the generated
 * CreateDocuments migration.
 */
export class DocumentsRls1782671200000 implements MigrationInterface {
  name = 'DocumentsRls1782671200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "documents" ENABLE ROW LEVEL SECURITY');
    await queryRunner.query(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON "documents" TO authenticated',
    );
    await queryRunner.query(`
      CREATE POLICY documents_owner ON "documents"
        TO authenticated
        USING (user_id = auth.uid())
        WITH CHECK (user_id = auth.uid())
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP POLICY IF EXISTS documents_owner ON "documents"');
    await queryRunner.query(
      'REVOKE SELECT, INSERT, UPDATE, DELETE ON "documents" FROM authenticated',
    );
    await queryRunner.query('ALTER TABLE "documents" DISABLE ROW LEVEL SECURITY');
  }
}
