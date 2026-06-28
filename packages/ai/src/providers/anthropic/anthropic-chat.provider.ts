import Anthropic from '@anthropic-ai/sdk';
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
import { splitSystem } from '../shared';

const MODELS: ModelInfo[] = [
  { id: 'claude-opus-4-8', label: 'Claude Opus 4.8', contextWindow: 200_000 },
  { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6', contextWindow: 200_000 },
  { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5', contextWindow: 200_000 },
];

// Anthropic requires an explicit output cap.
const DEFAULT_MAX_TOKENS = 4096;

function toMessages(turns: ChatMessage[]): Anthropic.MessageParam[] {
  return turns.map((message) => ({
    role: message.role === 'assistant' ? 'assistant' : 'user',
    content: message.content,
  }));
}

/** Anthropic chat adapter. Maps the neutral port to the Messages API. */
export class AnthropicChatProvider implements LLMProvider {
  readonly id = 'anthropic';
  private readonly client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  listModels(): ModelInfo[] {
    return MODELS;
  }

  countTokens(messages: ChatMessage[]): number {
    return estimateMessageTokens(messages);
  }

  async chat(params: ChatCompletionParams): Promise<ChatResult> {
    const { system, turns } = splitSystem(params.messages);
    const message = await this.client.messages.create({
      model: params.model,
      max_tokens: params.maxTokens ?? DEFAULT_MAX_TOKENS,
      system: system || undefined,
      messages: toMessages(turns),
      temperature: params.temperature,
    });

    const content = message.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');

    return {
      content,
      model: params.model,
      usage: {
        promptTokens: message.usage.input_tokens,
        completionTokens: message.usage.output_tokens,
        totalTokens: message.usage.input_tokens + message.usage.output_tokens,
      },
      finishReason: message.stop_reason ?? undefined,
    };
  }

  async *chatStream(params: ChatCompletionParams): AsyncIterable<ChatChunk> {
    const { system, turns } = splitSystem(params.messages);
    const stream = await this.client.messages.create({
      model: params.model,
      max_tokens: params.maxTokens ?? DEFAULT_MAX_TOKENS,
      system: system || undefined,
      messages: toMessages(turns),
      temperature: params.temperature,
      stream: true,
    });

    let promptTokens = 0;
    let completionTokens = 0;
    for await (const event of stream) {
      if (event.type === 'message_start') {
        promptTokens = event.message.usage.input_tokens;
      } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield { delta: event.delta.text, done: false };
      } else if (event.type === 'message_delta') {
        completionTokens = event.usage.output_tokens;
      }
    }

    yield {
      delta: '',
      done: true,
      usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens },
    };
  }
}

export class AnthropicChatFactory implements ChatProviderFactory {
  readonly id = 'anthropic';
  readonly label = 'Anthropic';

  listModels(): ModelInfo[] {
    return MODELS;
  }

  create(apiKey: string): LLMProvider {
    return new AnthropicChatProvider(apiKey);
  }
}
