import { GoogleGenAI } from '@google/genai';
import { EMBEDDING_MODEL, EMBEDDING_DIMENSIONS } from '@goodspeed/types';
import type { EmbeddingProvider } from '../../ports/embedding';

/**
 * The one pinned embedding adapter: Gemini gemini-embedding-001 at 768 dims.
 * Implements the neutral EmbeddingProvider port; the rest of the app never
 * touches the Gemini SDK directly. Vectors are L2-normalized because Gemini
 * recommends normalizing when outputDimensionality is below the native 3072.
 */
export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly id = 'gemini';
  readonly model = EMBEDDING_MODEL;
  readonly dimensions = EMBEDDING_DIMENSIONS;

  private readonly client: GoogleGenAI;

  constructor(apiKey: string) {
    if (!apiKey) throw new Error('GEMINI_API_KEY is required for the embedding provider');
    this.client = new GoogleGenAI({ apiKey });
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];

    const response = await this.client.models.embedContent({
      model: this.model,
      contents: texts,
      config: { outputDimensionality: this.dimensions },
    });

    const embeddings = response.embeddings ?? [];
    if (embeddings.length !== texts.length) {
      throw new Error(
        `Embedding provider returned ${embeddings.length} vectors for ${texts.length} inputs`,
      );
    }

    return embeddings.map((embedding, i) => {
      const values = embedding.values ?? [];
      if (values.length !== this.dimensions) {
        throw new Error(
          `Embedding ${i} has ${values.length} dims, expected ${this.dimensions}`,
        );
      }
      return normalize(values);
    });
  }
}

/** L2-normalize to a unit vector so cosine and inner-product searches agree. */
function normalize(vector: number[]): number[] {
  let sumSquares = 0;
  for (const value of vector) sumSquares += value * value;
  const magnitude = Math.sqrt(sumSquares);
  if (magnitude === 0) return vector;
  return vector.map((value) => value / magnitude);
}
