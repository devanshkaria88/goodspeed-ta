import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * A retrievable slice of a document. `userId` is denormalized onto the row so
 * RLS works without a join back to `documents` (the brief calls this out).
 *
 * The `embedding vector(768)` column is intentionally NOT mapped here: TypeORM
 * has no pgvector type, so the column, its HNSW index, the FK cascade and RLS are
 * added in a hand-authored migration (the sanctioned raw-SQL exception). Chunks
 * are written and searched via parameterized raw SQL that casts to `::vector`.
 */
@Entity('document_chunks')
export class DocumentChunkEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column('uuid')
  documentId!: string;

  @Index()
  @Column('uuid')
  userId!: string;

  @Column('int')
  chunkIndex!: number;

  @Column('text')
  content!: string;

  @Column('text')
  embeddingModel!: string;

  @Column('int')
  tokenCount!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
