import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateDocumentChunks1782673987217 implements MigrationInterface {
    name = 'CreateDocumentChunks1782673987217'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "document_chunks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "document_id" uuid NOT NULL, "user_id" uuid NOT NULL, "chunk_index" integer NOT NULL, "content" text NOT NULL, "embedding_model" text NOT NULL, "token_count" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7f9060084e9b872dbb567193978" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b371ff8bc1e4f65fc3d01420be" ON "document_chunks"  ("document_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_673cffe61e9a7a0872e3ae154f" ON "document_chunks"  ("user_id") `);
        await queryRunner.query(`ALTER TABLE "documents" ALTER COLUMN "tags" SET DEFAULT '{}'::text[]`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "documents" ALTER COLUMN "tags" SET DEFAULT '{}'`);
        await queryRunner.query(`DROP INDEX "public"."IDX_673cffe61e9a7a0872e3ae154f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b371ff8bc1e4f65fc3d01420be"`);
        await queryRunner.query(`DROP TABLE "document_chunks"`);
    }

}
