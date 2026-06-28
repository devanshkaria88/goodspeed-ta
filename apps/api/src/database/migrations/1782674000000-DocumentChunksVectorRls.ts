import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hand-authored, the sanctioned exception: TypeORM has no pgvector type and
 * cannot express HNSW indexes or RLS. Runs after the generated
 * CreateDocumentChunks migration.
 *
 * Adds the 768-dim embedding column (the pinned dimension), an HNSW index for
 * cosine search (matches the `<=>` queries in RetrievalService), a cascade FK so
 * deleting a document removes its chunks, and the owner RLS policy. `user_id` is
 * denormalized onto the row so the policy needs no join.
 */
export class DocumentChunksVectorRls1782674000000 implements MigrationInterface {
  name = 'DocumentChunksVectorRls1782674000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "document_chunks" ADD COLUMN "embedding" vector(768) NOT NULL');

    await queryRunner.query(`
      CREATE INDEX document_chunks_embedding_hnsw
        ON "document_chunks"
        USING hnsw (embedding vector_cosine_ops)
    `);

    await queryRunner.query(`
      ALTER TABLE "document_chunks"
        ADD CONSTRAINT fk_document_chunks_document
        FOREIGN KEY (document_id) REFERENCES "documents"(id) ON DELETE CASCADE
    `);

    await queryRunner.query('ALTER TABLE "document_chunks" ENABLE ROW LEVEL SECURITY');
    await queryRunner.query(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON "document_chunks" TO authenticated',
    );
    await queryRunner.query(`
      CREATE POLICY document_chunks_owner ON "document_chunks"
        TO authenticated
        USING (user_id = auth.uid())
        WITH CHECK (user_id = auth.uid())
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP POLICY IF EXISTS document_chunks_owner ON "document_chunks"');
    await queryRunner.query(
      'REVOKE SELECT, INSERT, UPDATE, DELETE ON "document_chunks" FROM authenticated',
    );
    await queryRunner.query('ALTER TABLE "document_chunks" DISABLE ROW LEVEL SECURITY');
    await queryRunner.query(
      'ALTER TABLE "document_chunks" DROP CONSTRAINT IF EXISTS fk_document_chunks_document',
    );
    await queryRunner.query('DROP INDEX IF EXISTS document_chunks_embedding_hnsw');
    await queryRunner.query('ALTER TABLE "document_chunks" DROP COLUMN IF EXISTS "embedding"');
  }
}
