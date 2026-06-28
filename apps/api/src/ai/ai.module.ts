import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AnthropicChatFactory,
  GeminiChatFactory,
  GeminiEmbeddingProvider,
  OpenAIChatFactory,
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
        // Registering a factory is the entire cost of adding a chat vendor.
        return new ProviderRegistry(embeddings)
          .register(new AnthropicChatFactory())
          .register(new OpenAIChatFactory())
          .register(new GeminiChatFactory());
      },
    },
  ],
  exports: [EMBEDDING_PROVIDER, PROVIDER_REGISTRY],
})
export class AiModule {}
