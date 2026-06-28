import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hand-authored, the sanctioned exception: owner RLS and the cascade FK for
 * conversation_summaries. Runs after ConversationSummaries.
 */
export class ConversationSummariesRls1782675900000 implements MigrationInterface {
  name = 'ConversationSummariesRls1782675900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "conversation_summaries"
        ADD CONSTRAINT fk_conversation_summaries_conversation
        FOREIGN KEY (conversation_id) REFERENCES "conversations"(id) ON DELETE CASCADE
    `);

    await queryRunner.query('ALTER TABLE "conversation_summaries" ENABLE ROW LEVEL SECURITY');
    await queryRunner.query(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON "conversation_summaries" TO authenticated',
    );
    await queryRunner.query(`
      CREATE POLICY conversation_summaries_owner ON "conversation_summaries"
        TO authenticated
        USING (user_id = auth.uid())
        WITH CHECK (user_id = auth.uid())
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP POLICY IF EXISTS conversation_summaries_owner ON "conversation_summaries"',
    );
    await queryRunner.query(
      'REVOKE SELECT, INSERT, UPDATE, DELETE ON "conversation_summaries" FROM authenticated',
    );
    await queryRunner.query('ALTER TABLE "conversation_summaries" DISABLE ROW LEVEL SECURITY');
    await queryRunner.query(
      'ALTER TABLE "conversation_summaries" DROP CONSTRAINT IF EXISTS fk_conversation_summaries_conversation',
    );
  }
}
