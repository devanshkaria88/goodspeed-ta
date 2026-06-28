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

const MODELS: ModelInfo[] = [
  { id: 'gpt-4.1', label: 'GPT-4.1', contextWindow: 1_047_576 },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', contextWindow: 1_047_576 },
  { id: 'gpt-4o', label: 'GPT-4o', contextWindow: 128_000 },
];

function toMessages(messages: ChatMessage[]): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
  // OpenAI takes the system prompt inline, so the neutral roles map one to one.
  return messages.map((message) => ({ role: message.role, content: message.content }));
}

/** OpenAI chat adapter. Maps the neutral port to the stable Chat Completions API. */
export class OpenAIChatProvider implements LLMProvider {
  readonly id = 'openai';
  private readonly client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  listModels(): ModelInfo[] {
    return MODELS;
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

export class OpenAIChatFactory implements ChatProviderFactory {
  readonly id = 'openai';
  readonly label = 'OpenAI';

  listModels(): ModelInfo[] {
    return MODELS;
  }

  create(apiKey: string): LLMProvider {
    return new OpenAIChatProvider(apiKey);
  }
}
