/**
 * Shared domain primitives used across the API and the AI package.
 *
 * This is NOT the API contract. The contract is owned by the NestJS layer and
 * generated into `@goodspeed/api-client`. What lives here are stable domain
 * constants and vocabulary that both the backend and the provider abstraction
 * need to agree on.
 */

// Chat providers are not a fixed list here. They are registered at runtime in the
// provider registry: Anthropic and Gemini have their own adapters, and every
// OpenAI-compatible vendor comes from the catalog as config. The API exposes the
// live set through GET /providers, which is the single source of truth the
// frontend reads. So there is deliberately no PROVIDER_IDS enum to drift.

/** Provider-neutral message roles. */
export type ChatRole = 'system' | 'user' | 'assistant';

/** Describes a model a provider can serve; drives the model dropdown. */
export interface ModelInfo {
  id: string;
  label: string;
  /** Token budget used by context-window management. */
  contextWindow: number;
}

/**
 * Embeddings are pinned to one model/provider on purpose: pgvector columns are
 * fixed-dimension, and mixing dimensions across a corpus breaks similarity search.
 *
 * The brief pinned text-embedding-004 at 768 dims. That model has since been
 * retired on the Gemini platform, so we pin the current model (gemini-embedding-001)
 * and hold the dimension at 768 via outputDimensionality. The locked decision was
 * really about a single model and a fixed 768-dim column; both still hold.
 */
export const EMBEDDING_PROVIDER_ID = 'gemini' as const;
export const EMBEDDING_MODEL = 'gemini-embedding-001' as const;
export const EMBEDDING_DIMENSIONS = 768 as const;
