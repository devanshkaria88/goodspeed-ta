import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AnthropicChatFactory,
  GeminiChatFactory,
  GeminiEmbeddingProvider,
  OPENAI_COMPATIBLE_PROVIDERS,
  OpenAICompatibleFactory,
  ProviderRegistry,
  type EmbeddingProvider,
} from '@goodspeed/ai';

/** DI tokens for the provider-neutral AI layer. */
export const EMBEDDING_PROVIDER = 'EMBEDDING_PROVIDER';
export const PROVIDER_REGISTRY = 'PROVIDER_REGISTRY';

/**
 * Wires the AI layer into Nest. The embedding provider is pinned and server-keyed.
 * The registry is the single seam for chat providers. Anthropic and Gemini each
 * have their own adapter (their APIs differ). Every OpenAI-compatible vendor is
 * registered from the catalog, so adding one (Groq, Together, OpenRouter, Ollama,
 * ...) is a config entry in that catalog, with zero code or app changes here.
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
        const registry = new ProviderRegistry(embeddings)
          .register(new AnthropicChatFactory())
          .register(new GeminiChatFactory());
        // Every OpenAI-compatible provider in the catalog, registered from config.
        for (const config of OPENAI_COMPATIBLE_PROVIDERS) {
          registry.register(new OpenAICompatibleFactory(config));
        }
        return registry;
      },
    },
  ],
  exports: [EMBEDDING_PROVIDER, PROVIDER_REGISTRY],
})
export class AiModule {}
