import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hand-authored, the sanctioned exception: RLS and the cascade FK that TypeORM
 * does not generate here. Runs after ChatProviderKeys.
 *
 * Enables owner RLS on conversations, messages, and provider_keys (each row
 * restricted to `user_id = auth.uid()`), and cascades message deletion from the
 * parent conversation. `user_id` is denormalized onto messages so the policy
 * needs no join.
 */
export class ChatProviderKeysRls1782674900000 implements MigrationInterface {
  name = 'ChatProviderKeysRls1782674900000';

  private readonly tables = ['conversations', 'messages', 'provider_keys'];

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "messages"
        ADD CONSTRAINT fk_messages_conversation
        FOREIGN KEY (conversation_id) REFERENCES "conversations"(id) ON DELETE CASCADE
    `);

    for (const table of this.tables) {
      await queryRunner.query(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      await queryRunner.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON "${table}" TO authenticated`,
      );
      await queryRunner.query(`
        CREATE POLICY ${table}_owner ON "${table}"
          TO authenticated
          USING (user_id = auth.uid())
          WITH CHECK (user_id = auth.uid())
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of this.tables) {
      await queryRunner.query(`DROP POLICY IF EXISTS ${table}_owner ON "${table}"`);
      await queryRunner.query(
        `REVOKE SELECT, INSERT, UPDATE, DELETE ON "${table}" FROM authenticated`,
      );
      await queryRunner.query(`ALTER TABLE "${table}" DISABLE ROW LEVEL SECURITY`);
    }
    await queryRunner.query('ALTER TABLE "messages" DROP CONSTRAINT IF EXISTS fk_messages_conversation');
  }
}
