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
// Anthropic and Gemini have their own APIs, so they each get an adapter.
export {
  AnthropicChatProvider,
  AnthropicChatFactory,
} from './providers/anthropic/anthropic-chat.provider';
export { GeminiChatProvider, GeminiChatFactory } from './providers/gemini/gemini-chat.provider';

// Every OpenAI-compatible vendor (OpenAI, Groq, Together, OpenRouter, Ollama, ...)
// shares this one adapter. New ones are added to the catalog as config, not code.
export {
  OpenAICompatibleProvider,
  OpenAICompatibleFactory,
} from './providers/openai-compatible/openai-compatible.provider';
export type { OpenAICompatibleConfig } from './providers/openai-compatible/openai-compatible.provider';
export { OPENAI_COMPATIBLE_PROVIDERS } from './providers/openai-compatible/catalog';

// RAG utilities.
export { chunkText } from './rag/chunker';
export type { Chunk, ChunkOptions } from './rag/chunker';
export { estimateTokens, estimateMessageTokens } from './rag/token-estimator';

// Shared constants and enums.
export * from '@goodspeed/types';
