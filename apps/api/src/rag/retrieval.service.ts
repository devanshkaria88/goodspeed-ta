import { Inject, Injectable } from '@nestjs/common';
import type { EmbeddingProvider } from '@goodspeed/ai';
import { TransactionContextService } from '../database/transaction-context.service';
import { EMBEDDING_PROVIDER } from '../ai/ai.module';
import { toVectorLiteral } from './vector.util';

export interface RetrievedChunk {
  id: string;
  documentId: string;
  content: string;
  /** Cosine similarity in [0, 1]; higher is closer. */
  similarity: number;
}

export interface ResolvedSource {
  id: string;
  documentId: string;
  documentTitle: string;
  snippet: string;
}

const DEFAULT_LIMIT = 6;
const SNIPPET_LENGTH = 300;

/**
 * Vector search over the caller's chunks. RLS restricts the scan to the user's
 * rows, so retrieval can never surface another user's content.
 */
@Injectable()
export class RetrievalService {
  constructor(
    private readonly tx: TransactionContextService,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
  ) {}

  async search(query: string, limit: number = DEFAULT_LIMIT): Promise<RetrievedChunk[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const [queryVector] = await this.embeddings.embed([trimmed]);
    const literal = toVectorLiteral(queryVector);

    const rows: Array<{ id: string; documentId: string; content: string; similarity: string }> =
      await this.tx.manager.query(
        `SELECT id,
                document_id AS "documentId",
                content,
                1 - (embedding <=> $1::vector) AS similarity
         FROM document_chunks
         ORDER BY embedding <=> $1::vector
         LIMIT $2`,
        [literal, limit],
      );

    return rows.map((row) => ({
      id: row.id,
      documentId: row.documentId,
      content: row.content,
      similarity: Number(row.similarity),
    }));
  }

  /**
   * Resolve a message's citation chunk ids to readable sources (document title +
   * excerpt), preserving the input order so [n] markers line up. RLS-scoped, so a
   * chunk from another user simply resolves to nothing.
   */
  async resolveSources(ids: string[]): Promise<ResolvedSource[]> {
    if (ids.length === 0) return [];

    const rows: Array<{
      id: string;
      documentId: string;
      documentTitle: string;
      content: string;
    }> = await this.tx.manager.query(
      `SELECT c.id,
              c.document_id AS "documentId",
              d.title AS "documentTitle",
              c.content
       FROM document_chunks c
       JOIN documents d ON d.id = c.document_id
       WHERE c.id = ANY($1::uuid[])`,
      [ids],
    );

    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids
      .map((id) => byId.get(id))
      .filter((row): row is (typeof rows)[number] => Boolean(row))
      .map((row) => ({
        id: row.id,
        documentId: row.documentId,
        documentTitle: row.documentTitle,
        snippet:
          row.content.length > SNIPPET_LENGTH
            ? `${row.content.slice(0, SNIPPET_LENGTH).trimEnd()}...`
            : row.content,
      }));
  }
}
