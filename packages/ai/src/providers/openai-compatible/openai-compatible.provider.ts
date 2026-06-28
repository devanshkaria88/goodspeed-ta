import OpenAI from 'openai';
import type {
  ChatChunk,
  ChatCompletionParams,
  ChatMessage,
  ChatResult,
  LLMProvider,
  ModelInfo,
} from '../../ports/chat';
import type { ChatProviderFactory } from '../../registry/provider-registry';
import { estimateMessageTokens } from '../../rag/token-estimator';

/**
 * Everything needed to talk to one OpenAI-compatible endpoint. This is the unit
 * of configuration: OpenAI, Groq, Together, OpenRouter, and a local Ollama all
 * speak the same `/v1/chat/completions` protocol and differ only by these fields.
 * Adding such a provider is adding one of these objects, with no new code.
 */
export interface OpenAICompatibleConfig {
  id: string;
  label: string;
  /** Base URL ending in the OpenAI-style version path, e.g. https://api.groq.com/openai/v1 */
  baseURL: string;
  /** Models this endpoint serves, with context windows for budgeting. */
  models: ModelInfo[];
  /** False for keyless local servers (Ollama). A placeholder is sent so the SDK is happy. */
  apiKeyRequired?: boolean;
}

function toMessages(messages: ChatMessage[]): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
  // The OpenAI protocol takes the system prompt inline, so neutral roles map one to one.
  return messages.map((message) => ({ role: message.role, content: message.content }));
}

/**
 * One adapter for every OpenAI-compatible vendor. The base URL (and key) come from
 * config, so the same code serves OpenAI, Groq, Together, OpenRouter, and Ollama.
 */
export class OpenAICompatibleProvider implements LLMProvider {
  readonly id: string;
  private readonly client: OpenAI;
  private readonly models: ModelInfo[];

  constructor(config: OpenAICompatibleConfig, apiKey: string) {
    this.id = config.id;
    this.models = config.models;
    this.client = new OpenAI({
      // Keyless endpoints (Ollama) still need a non-empty string for the SDK.
      apiKey: apiKey || 'not-required',
      baseURL: config.baseURL,
      // A user-supplied endpoint could hang; cap the wait and do not amplify retries.
      timeout: 30_000,
      maxRetries: 0,
    });
  }

  listModels(): ModelInfo[] {
    return this.models;
  }

  countTokens(messages: ChatMessage[]): number {
    return estimateMessageTokens(messages);
  }

  async chat(params: ChatCompletionParams): Promise<ChatResult> {
    const completion = await this.client.chat.completions.create({
      model: params.model,
      messages: toMessages(params.messages),
      temperature: params.temperature,
      max_tokens: params.maxTokens,
    });

    const choice = completion.choices[0];
    return {
      content: choice?.message?.content ?? '',
      model: params.model,
      usage: {
        promptTokens: completion.usage?.prompt_tokens ?? 0,
        completionTokens: completion.usage?.completion_tokens ?? 0,
        totalTokens: completion.usage?.total_tokens ?? 0,
      },
      finishReason: choice?.finish_reason ?? undefined,
    };
  }

  async *chatStream(params: ChatCompletionParams): AsyncIterable<ChatChunk> {
    const stream = await this.client.chat.completions.create({
      model: params.model,
      messages: toMessages(params.messages),
      temperature: params.temperature,
      max_tokens: params.maxTokens,
      stream: true,
      stream_options: { include_usage: true },
    });

    let usage: ChatChunk['usage'];
    for await (const chunk of stream) {
      if (chunk.usage) {
        usage = {
          promptTokens: chunk.usage.prompt_tokens,
          completionTokens: chunk.usage.completion_tokens,
          totalTokens: chunk.usage.total_tokens,
        };
      }
      const delta = chunk.choices[0]?.delta?.content ?? '';
      if (delta) yield { delta, done: false };
    }

    yield { delta: '', done: true, usage };
  }
}

/**
 * Builds an OpenAICompatibleProvider from a config entry. The registry registers
 * one of these per entry in the catalog, so the catalog is the only thing that
 * changes when a new OpenAI-compatible vendor is added.
 */
export class OpenAICompatibleFactory implements ChatProviderFactory {
  constructor(private readonly config: OpenAICompatibleConfig) {}

  get id(): string {
    return this.config.id;
  }

  get label(): string {
    return this.config.label;
  }

  listModels(): ModelInfo[] {
    return this.config.models;
  }

  create(apiKey: string): LLMProvider {
    return new OpenAICompatibleProvider(this.config, apiKey);
  }
}
