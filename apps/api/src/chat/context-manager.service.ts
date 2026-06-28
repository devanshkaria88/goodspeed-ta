import { Injectable } from '@nestjs/common';
import type { ChatMessage, LLMProvider } from '@goodspeed/ai';
import type { RetrievedChunk } from '../rag/retrieval.service';

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface BuildContextInput {
  provider: LLMProvider;
  model: string;
  contextWindow: number;
  retrieved: RetrievedChunk[];
  history: HistoryTurn[];
}

export interface BuiltContext {
  messages: ChatMessage[];
  promptTokens: number;
  /** Turns dropped to fit the budget; Phase 5 compacts these into a summary. */
  droppedTurns: number;
}

const SYSTEM_PREAMBLE = `You are Goodspeed, an assistant that answers questions from the user's personal knowledge base.
Use the numbered context below to answer, and cite sources inline with [n] matching the context numbers.
If the context does not contain the answer, say so plainly. You may add general knowledge, but make clear when something is not from their documents.`;

// Reserve headroom for the model's reply, and stay under a fraction of the window.
const RESPONSE_RESERVE = 1024;
const SAFETY_FRACTION = 0.7;

/**
 * Assembles the prompt under the model's token budget.
 *
 * Branches: under budget, send everything; over budget, slide the window keeping
 * the system context and the most recent turns (the latest user turn is always
 * kept). Phase 5 adds the third branch: compact dropped turns into a stored
 * summary instead of discarding them.
 */
@Injectable()
export class ContextManagerService {
  build(input: BuildContextInput): BuiltContext {
    const systemMessage: ChatMessage = {
      role: 'system',
      content: this.buildSystem(input.retrieved),
    };

    const budget = Math.floor(input.contextWindow * SAFETY_FRACTION) - RESPONSE_RESERVE;
    const turns: ChatMessage[] = input.history.map((turn) => ({
      role: turn.role,
      content: turn.content,
    }));

    const kept: ChatMessage[] = [];
    let used = input.provider.countTokens([systemMessage], input.model);

    for (let i = turns.length - 1; i >= 0; i--) {
      const cost = input.provider.countTokens([turns[i]], input.model);
      if (used + cost > budget && kept.length > 0) break;
      kept.unshift(turns[i]);
      used += cost;
    }

    const messages = [systemMessage, ...kept];
    return {
      messages,
      promptTokens: input.provider.countTokens(messages, input.model),
      droppedTurns: turns.length - kept.length,
    };
  }

  private buildSystem(retrieved: RetrievedChunk[]): string {
    if (retrieved.length === 0) {
      return `${SYSTEM_PREAMBLE}\n\nContext: (no relevant documents found)`;
    }
    const context = retrieved.map((chunk, i) => `[${i + 1}] ${chunk.content}`).join('\n\n');
    return `${SYSTEM_PREAMBLE}\n\nContext:\n${context}`;
  }
}
