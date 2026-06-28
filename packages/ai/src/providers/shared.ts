import type { ChatMessage } from '../ports/chat';

/**
 * Most chat APIs take the system prompt out-of-band from the turn list. Split the
 * neutral messages into a single system string (system turns concatenated) and the
 * remaining user/assistant turns in order.
 */
export function splitSystem(messages: ChatMessage[]): {
  system: string;
  turns: ChatMessage[];
} {
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');
  const turns = messages.filter((m) => m.role !== 'system');
  return { system, turns };
}
