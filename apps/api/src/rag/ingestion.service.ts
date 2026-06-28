import { Inject, Injectable, Logger } from '@nestjs/common';
import { chunkText, type Chunk, type EmbeddingProvider } from '@goodspeed/ai';
import { TransactionContextService } from '../database/transaction-context.service';
import { EMBEDDING_PROVIDER } from '../ai/ai.module';
import { toVectorLiteral } from './vector.util';

const TARGET_TOKENS = 512;
const OVERLAP_TOKENS = 50;
// Embed in batches so one giant document does not become one giant request.
const EMBED_BATCH = 96;
// Columns per row in the chunk insert (keep in sync with the INSERT below).
const COLS_PER_ROW = 7;

/**
 * Turns a document into retrievable, embedded chunks. Runs inside the request's
 * RLS transaction, so deletes and inserts are automatically scoped to the owner
 * and the chunk rows satisfy the `user_id = auth.uid()` write check.
 */
@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly tx: TransactionContextService,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
  ) {}

  /** Replace a document's chunks with freshly chunked + embedded ones. */
  async ingestDocument(documentId: string, userId: string, content: string): Promise<number> {
    await this.tx.manager.query('DELETE FROM document_chunks WHERE document_id = $1', [documentId]);

    const chunks = chunkText(content, {
      targetTokens: TARGET_TOKENS,
      overlapTokens: OVERLAP_TOKENS,
    });
    if (chunks.length === 0) return 0;

    let stored = 0;
    for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
      const batch = chunks.slice(i, i + EMBED_BATCH);
      const vectors = await this.embeddings.embed(batch.map((c) => c.content));
      await this.insertChunks(documentId, userId, batch, vectors);
      stored += batch.length;
    }

    this.logger.log(`Ingested ${stored} chunk(s) for document ${documentId}`);
    return stored;
  }

  private async insertChunks(
    documentId: string,
    userId: string,
    chunks: Chunk[],
    vectors: number[][],
  ): Promise<void> {
    const rows: string[] = [];
    const params: unknown[] = [];

    chunks.forEach((chunk, i) => {
      const base = i * COLS_PER_ROW;
      rows.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}::vector, $${base + 6}, $${base + 7})`,
      );
      params.push(
        documentId,
        userId,
        chunk.index,
        chunk.content,
        toVectorLiteral(vectors[i]),
        this.embeddings.model,
        chunk.tokenCount,
      );
    });

    await this.tx.manager.query(
      `INSERT INTO document_chunks
         (document_id, user_id, chunk_index, content, embedding, embedding_model, token_count)
       VALUES ${rows.join(', ')}`,
      params,
    );
  }
}
