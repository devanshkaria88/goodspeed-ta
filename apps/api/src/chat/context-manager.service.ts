import { Injectable } from '@nestjs/common';
import type { ChatMessage, LLMProvider } from '@goodspeed/ai';
import type { RetrievedChunk } from '../rag/retrieval.service';

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface TurnSelection {
  /** Most recent turns that fit the budget (latest turn always kept). */
  kept: HistoryTurn[];
  /** Older turns that did not fit; candidates for summary compaction. */
  dropped: HistoryTurn[];
}

const SYSTEM_PREAMBLE = `You are Goodspeed, an assistant that answers questions from the user's personal knowledge base.
Use the numbered context below to answer, and cite sources inline with [n] matching the context numbers.
If the context does not contain the answer, say so plainly. You may add general knowledge, but make clear when something is not from their documents.`;

// Reserve headroom for the reply, and stay under a fraction of the window.
const RESPONSE_RESERVE = 1024;
const SAFETY_FRACTION = 0.7;

/**
 * Token-budget assembly for a chat turn.
 *
 * `buildSystem` produces the system message (preamble + running summary +
 * retrieved context). `selectTurns` slides the window: it keeps the most recent
 * turns that fit under the budget and reports the older ones it dropped, which
 * ChatService folds into the stored summary (the compaction branch).
 */
@Injectable()
export class ContextManagerService {
  buildSystem(retrieved: RetrievedChunk[], summary: string | null): string {
    const parts = [SYSTEM_PREAMBLE];

    const trimmedSummary = summary?.trim();
    if (trimmedSummary) {
      parts.push(`Summary of earlier conversation:\n${trimmedSummary}`);
    }

    if (retrieved.length === 0) {
      parts.push('Context: (no relevant documents found)');
    } else {
      parts.push(`Context:\n${retrieved.map((chunk, i) => `[${i + 1}] ${chunk.content}`).join('\n\n')}`);
    }

    return parts.join('\n\n');
  }

  selectTurns(
    turns: HistoryTurn[],
    systemContent: string,
    provider: LLMProvider,
    model: string,
    contextWindow: number,
  ): TurnSelection {
    const systemTokens = provider.countTokens([{ role: 'system', content: systemContent }], model);
    const budget = Math.floor(contextWindow * SAFETY_FRACTION) - RESPONSE_RESERVE - systemTokens;

    const kept: HistoryTurn[] = [];
    let used = 0;
    for (let i = turns.length - 1; i >= 0; i--) {
      const turn = turns[i];
      const cost = provider.countTokens([{ role: turn.role, content: turn.content }], model);
      // Always keep at least the latest turn, even if it alone exceeds budget.
      if (used + cost > budget && kept.length > 0) break;
      kept.unshift(turn);
      used += cost;
    }

    const dropped = turns.slice(0, turns.length - kept.length);
    return { kept, dropped };
  }

  toMessages(systemContent: string, turns: HistoryTurn[]): ChatMessage[] {
    return [
      { role: 'system', content: systemContent },
      ...turns.map((turn) => ({ role: turn.role, content: turn.content }) as ChatMessage),
    ];
  }
}
