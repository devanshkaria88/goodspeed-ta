/**
 * Shared domain primitives used across the API and the AI package.
 *
 * This is NOT the API contract. The contract is owned by the NestJS layer and
 * generated into `@goodspeed/api-client`. What lives here are stable domain
 * constants and vocabulary that both the backend and the provider abstraction
 * need to agree on.
 */

/** Chat providers the system can talk to. Adding one is an adapter + registry entry. */
export const PROVIDER_IDS = ['anthropic', 'openai', 'gemini'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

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
 */
export const EMBEDDING_PROVIDER_ID = 'gemini' as const;
export const EMBEDDING_MODEL = 'text-embedding-004' as const;
export const EMBEDDING_DIMENSIONS = 768 as const;
