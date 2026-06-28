import { GoogleGenAI } from '@google/genai';
import type {
  ChatChunk,
  ChatCompletionParams,
  ChatMessage,
  ChatResult,
  LLMProvider,
  ModelInfo,
  TokenUsage,
} from '../../ports/chat';
import type { ChatProviderFactory } from '../../registry/provider-registry';
import { estimateMessageTokens } from '../../rag/token-estimator';
import { splitSystem } from '../shared';

const MODELS: ModelInfo[] = [
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', contextWindow: 1_048_576 },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', contextWindow: 1_048_576 },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', contextWindow: 1_048_576 },
];

interface GeminiUsageMeta {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

function toContents(turns: ChatMessage[]) {
  return turns.map((message) => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: message.content }],
  }));
}

function toUsage(meta: GeminiUsageMeta | undefined): TokenUsage {
  const promptTokens = meta?.promptTokenCount ?? 0;
  const completionTokens = meta?.candidatesTokenCount ?? 0;
  return {
    promptTokens,
    completionTokens,
    totalTokens: meta?.totalTokenCount ?? promptTokens + completionTokens,
  };
}

/** Gemini chat adapter. Maps the neutral port to @google/genai generateContent. */
export class GeminiChatProvider implements LLMProvider {
  readonly id = 'gemini';
  private readonly client: GoogleGenAI;

  constructor(apiKey: string) {
    this.client = new GoogleGenAI({ apiKey });
  }

  listModels(): ModelInfo[] {
    return MODELS;
  }

  countTokens(messages: ChatMessage[]): number {
    return estimateMessageTokens(messages);
  }

  async chat(params: ChatCompletionParams): Promise<ChatResult> {
    const { system, turns } = splitSystem(params.messages);
    const response = await this.client.models.generateContent({
      model: params.model,
      contents: toContents(turns),
      config: {
        systemInstruction: system || undefined,
        temperature: params.temperature,
        maxOutputTokens: params.maxTokens,
      },
    });

    return {
      content: response.text ?? '',
      model: params.model,
      usage: toUsage(response.usageMetadata),
      finishReason: response.candidates?.[0]?.finishReason as string | undefined,
    };
  }

  async *chatStream(params: ChatCompletionParams): AsyncIterable<ChatChunk> {
    const { system, turns } = splitSystem(params.messages);
    const stream = await this.client.models.generateContentStream({
      model: params.model,
      contents: toContents(turns),
      config: {
        systemInstruction: system || undefined,
        temperature: params.temperature,
        maxOutputTokens: params.maxTokens,
      },
    });

    let usage: TokenUsage | undefined;
    for await (const chunk of stream) {
      if (chunk.usageMetadata) usage = toUsage(chunk.usageMetadata);
      const delta = chunk.text ?? '';
      if (delta) yield { delta, done: false };
    }
    yield { delta: '', done: true, usage };
  }
}

export class GeminiChatFactory implements ChatProviderFactory {
  readonly id = 'gemini';
  readonly label = 'Google Gemini';

  listModels(): ModelInfo[] {
    return MODELS;
  }

  create(apiKey: string): LLMProvider {
    return new GeminiChatProvider(apiKey);
  }
}
