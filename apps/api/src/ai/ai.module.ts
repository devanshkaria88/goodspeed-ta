import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GeminiEmbeddingProvider,
  ProviderRegistry,
  type EmbeddingProvider,
} from '@goodspeed/ai';

/** DI tokens for the provider-neutral AI layer. */
export const EMBEDDING_PROVIDER = 'EMBEDDING_PROVIDER';
export const PROVIDER_REGISTRY = 'PROVIDER_REGISTRY';

/**
 * Wires the AI layer into Nest. The embedding provider is pinned and server-keyed.
 * The registry is the single seam for chat providers; adding a vendor is one
 * `registry.register(...)` line here plus its adapter file, with no other changes.
 */
@Global()
@Module({
  providers: [
    {
      provide: EMBEDDING_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): EmbeddingProvider =>
        new GeminiEmbeddingProvider(config.getOrThrow<string>('GEMINI_API_KEY')),
    },
    {
      provide: PROVIDER_REGISTRY,
      inject: [EMBEDDING_PROVIDER],
      useFactory: (embeddings: EmbeddingProvider): ProviderRegistry => {
        const registry = new ProviderRegistry(embeddings);
        // Chat provider factories are registered in Phase 4, e.g.:
        //   registry.register(new AnthropicChatFactory());
        return registry;
      },
    },
  ],
  exports: [EMBEDDING_PROVIDER, PROVIDER_REGISTRY],
})
export class AiModule {}
