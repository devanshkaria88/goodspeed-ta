/**
 * The provider-neutral AI layer. Application code imports only the ports and the
 * registry from here, never a vendor SDK. Adapters live under `./providers` and
 * are registered in the registry.
 */

// Neutral ports — the abstraction application code depends on.
export * from './ports';

// Provider registry — the single seam for adding vendors.
export * from './registry';

// Embedding adapter (pinned provider).
export { GeminiEmbeddingProvider } from './providers/gemini/gemini-embedding.provider';

// Chat adapters + factories. Registering a factory is all it takes to add a vendor.
export {
  AnthropicChatProvider,
  AnthropicChatFactory,
} from './providers/anthropic/anthropic-chat.provider';
export { OpenAIChatProvider, OpenAIChatFactory } from './providers/openai/openai-chat.provider';
export { GeminiChatProvider, GeminiChatFactory } from './providers/gemini/gemini-chat.provider';

// RAG utilities.
export { chunkText } from './rag/chunker';
export type { Chunk, ChunkOptions } from './rag/chunker';
export { estimateTokens, estimateMessageTokens } from './rag/token-estimator';

// Shared constants and enums.
export * from '@goodspeed/types';
