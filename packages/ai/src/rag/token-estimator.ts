import { encode } from 'gpt-tokenizer';
import type { ChatMessage } from '../ports/chat';

/**
 * Local token estimate. Uses GPT BPE (cl100k_base) as a provider-neutral
 * approximation. It is exact for OpenAI and close enough for Anthropic/Gemini to
 * drive chunk sizing and context budgeting, which always run under a safety
 * threshold. Cheap and synchronous, so no per-turn network call is needed.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return encode(text).length;
}

// Rough per-message structural overhead (role markers, delimiters).
const PER_MESSAGE_OVERHEAD = 4;

export function estimateMessageTokens(messages: ChatMessage[]): number {
  return messages.reduce(
    (total, message) => total + estimateTokens(message.content) + PER_MESSAGE_OVERHEAD,
    0,
  );
}
