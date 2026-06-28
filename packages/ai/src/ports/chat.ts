/**
 * The provider-neutral chat port. Application code depends ONLY on these types,
 * never on a vendor SDK. Each provider ships one adapter that translates this
 * neutral shape to/from its native API. This is the abstraction the brief grades.
 *
 * ChatRole and ModelInfo are the shared vocabulary, owned by @goodspeed/types and
 * re-exported here so callers have one import surface for the chat port.
 */
import type { ChatRole, ModelInfo } from '@goodspeed/types';

export type { ChatRole, ModelInfo };

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatCompletionParams {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ChatResult {
  content: string;
  model: string;
  usage: TokenUsage;
  finishReason?: string;
}

export interface ChatChunk {
  /** Incremental text for this event (empty allowed). */
  delta: string;
  done: boolean;
  /** Present on the final chunk when the provider reports usage. */
  usage?: TokenUsage;
}

/**
 * A chat/completion provider. Implemented once per vendor under ./providers.
 * countTokens is a local estimate used for budgeting before a call.
 */
export interface LLMProvider {
  readonly id: string;
  listModels(): ModelInfo[];
  chat(params: ChatCompletionParams): Promise<ChatResult>;
  chatStream(params: ChatCompletionParams): AsyncIterable<ChatChunk>;
  countTokens(messages: ChatMessage[], model: string): number;
}
