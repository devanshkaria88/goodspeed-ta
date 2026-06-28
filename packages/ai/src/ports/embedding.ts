/**
 * The provider-neutral embedding port. Embeddings are pinned to one provider
 * (Gemini text-embedding-004, 768 dims) because pgvector columns are
 * fixed-dimension, but the application still depends only on this interface.
 */
export interface EmbeddingProvider {
  readonly id: string;
  readonly model: string;
  readonly dimensions: number;
  /** Embed a batch of texts; returns one vector per input, in order. */
  embed(texts: string[]): Promise<number[][]>;
}
