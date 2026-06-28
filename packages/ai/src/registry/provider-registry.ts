import type { LLMProvider, ModelInfo } from '../ports/chat';
import type { EmbeddingProvider } from '../ports/embedding';

/** A user's stored key for a chat provider (already decrypted by the caller). */
export interface ProviderKeyRecord {
  providerId: string;
  apiKey: string;
}

/** What the settings/chat UI needs to render provider + model dropdowns. */
export interface ProviderDescriptor {
  id: string;
  label: string;
  models: ModelInfo[];
}

/**
 * One factory per chat vendor. It owns its id, its label, the models it offers,
 * and how to build a live LLMProvider from a user's API key. Adding a vendor is
 * exactly: implement this interface once, then register the instance. No
 * application code changes.
 */
export interface ChatProviderFactory {
  readonly id: string;
  readonly label: string;
  listModels(): ModelInfo[];
  create(apiKey: string): LLMProvider;
}

/**
 * The single place application code asks for providers. It never imports a
 * vendor SDK; it only knows the neutral ports and the registered factories.
 */
export class ProviderRegistry {
  private readonly factories = new Map<string, ChatProviderFactory>();

  constructor(private readonly embeddingProvider: EmbeddingProvider) {}

  register(factory: ChatProviderFactory): this {
    this.factories.set(factory.id, factory);
    return this;
  }

  /** Every provider the system supports, regardless of whether a key is stored. */
  listAllProviders(): ProviderDescriptor[] {
    return [...this.factories.values()].map(toDescriptor);
  }

  /**
   * Only providers the user has a key for. Drives the settings provider dropdown,
   * which must show exactly the providers with a stored key.
   */
  getAvailableProviders(userKeys: ProviderKeyRecord[]): ProviderDescriptor[] {
    const ids = new Set(userKeys.map((k) => k.providerId));
    return [...this.factories.values()].filter((f) => ids.has(f.id)).map(toDescriptor);
  }

  isKnownProvider(providerId: string): boolean {
    return this.factories.has(providerId);
  }

  /** Build a live chat provider for a request, using the user's decrypted key. */
  resolveChatProvider(providerId: string, apiKey: string): LLMProvider {
    const factory = this.factories.get(providerId);
    if (!factory) {
      throw new Error(`Unknown chat provider: ${providerId}`);
    }
    return factory.create(apiKey);
  }

  /** The pinned embedding provider (server-keyed, not user-configurable). */
  resolveEmbeddingProvider(): EmbeddingProvider {
    return this.embeddingProvider;
  }
}

function toDescriptor(factory: ChatProviderFactory): ProviderDescriptor {
  return { id: factory.id, label: factory.label, models: factory.listModels() };
}
