import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hand-authored, the sanctioned exception: extensions cannot be derived from
 * entities. Runs first (earliest timestamp). pgvector powers similarity search;
 * uuid-ossp / pgcrypto provide UUID generation. On Supabase the `postgres` role
 * is allowed to create all three.
 */
export class InitExtensions1782671000000 implements MigrationInterface {
  name = 'InitExtensions1782671000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS vector');
  }

  public async down(): Promise<void> {
    // Intentionally left in place. Dropping shared extensions could break
    // unrelated objects, and they are cheap to keep.
  }
}
