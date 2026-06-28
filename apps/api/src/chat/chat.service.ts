import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  estimateTokens,
  type LLMProvider,
  type ProviderRegistry,
  type TokenUsage,
} from '@goodspeed/ai';
import { TransactionContextService } from '../database/transaction-context.service';
import { PROVIDER_REGISTRY } from '../ai/ai.module';
import { RetrievalService } from '../rag/retrieval.service';
import { ProviderKeysService } from '../provider-keys/provider-keys.service';
import { ConversationEntity } from './conversation.entity';
import { MessageEntity } from './message.entity';
import { ContextManagerService, type HistoryTurn } from './context-manager.service';
import { ConversationSummaryService } from './conversation-summary.service';
import { filterToCitedSources } from './citation-filter';
import type { CreateConversationDto } from './dto/create-conversation.dto';

const RETRIEVAL_LIMIT = 6;
const DEFAULT_CONTEXT_WINDOW = 128_000;
const CHAT_TEMPERATURE = 0.3;

// Compact into a summary once at least this many old turns fall out of the window.
const COMPACT_MIN_TURNS = 2;
const SUMMARY_MAX_TOKENS = 512;
// The cheap model each provider uses to maintain the running summary.
const SUMMARY_MODELS: Record<string, string> = {
  anthropic: 'claude-haiku-4-5',
  openai: 'gpt-4o',
  gemini: 'gemini-2.5-flash',
};

interface PreparedTurn {
  provider: LLMProvider;
  systemContent: string;
  kept: HistoryTurn[];
  retrievedChunkIds: string[];
  userMessage: MessageEntity;
  isFirstExchange: boolean;
}

/** Optional per-turn provider/model switch (the user changed the dropdowns mid-chat). */
export interface ModelOverride {
  providerId?: string;
  model?: string;
}

/**
 * Orchestrates a chat turn: retrieve grounding chunks, assemble a budgeted
 * prompt, call the user's chosen provider through the neutral port, and persist
 * both turns with citations and token usage. All DB work is RLS-scoped.
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly tx: TransactionContextService,
    private readonly retrieval: RetrievalService,
    private readonly providerKeys: ProviderKeysService,
    private readonly context: ContextManagerService,
    private readonly summaries: ConversationSummaryService,
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
  ) {}

  private get conversations() {
    return this.tx.manager.getRepository(ConversationEntity);
  }

  private get messages() {
    return this.tx.manager.getRepository(MessageEntity);
  }

  async createConversation(userId: string, dto: CreateConversationDto): Promise<ConversationEntity> {
    if (!this.registry.isKnownProvider(dto.providerId)) {
      throw new BadRequestException(`Unknown provider "${dto.providerId}"`);
    }
    if (!this.findModel(dto.providerId, dto.model)) {
      throw new BadRequestException(`Unknown model "${dto.model}" for ${dto.providerId}`);
    }
    return this.conversations.save(
      this.conversations.create({
        userId,
        title: dto.title?.trim() || 'New conversation',
        providerId: dto.providerId,
        model: dto.model,
      }),
    );
  }

  listConversations(): Promise<ConversationEntity[]> {
    return this.conversations.find({ order: { updatedAt: 'DESC' } });
  }

  async getConversation(id: string): Promise<ConversationEntity> {
    const conversation = await this.conversations.findOne({ where: { id } });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  async getMessages(conversationId: string): Promise<MessageEntity[]> {
    await this.getConversation(conversationId); // 404s if not the caller's
    return this.messages.find({ where: { conversationId }, order: { createdAt: 'ASC' } });
  }

  async deleteConversation(id: string): Promise<void> {
    const conversation = await this.getConversation(id);
    await this.conversations.remove(conversation);
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    content: string,
    override?: ModelOverride,
  ): Promise<{ userMessage: MessageEntity; assistantMessage: MessageEntity }> {
    const conversation = await this.getConversation(conversationId);
    const prepared = await this.prepareTurn(conversation, userId, content, override);

    const result = await prepared.provider.chat({
      model: conversation.model,
      messages: this.context.toMessages(prepared.systemContent, prepared.kept),
      temperature: CHAT_TEMPERATURE,
    });

    const assistantMessage = await this.persistAssistant(conversation, userId, content, prepared, {
      content: result.content,
      usage: result.usage,
    });
    return { userMessage: prepared.userMessage, assistantMessage };
  }

  /**
   * Same turn, streamed. onDelta fires for each token as it arrives; the full
   * assistant message is persisted with usage and citations once the stream ends.
   */
  async streamMessage(
    userId: string,
    conversationId: string,
    content: string,
    onDelta: (delta: string) => void,
    override?: ModelOverride,
  ): Promise<{ userMessage: MessageEntity; assistantMessage: MessageEntity }> {
    const conversation = await this.getConversation(conversationId);
    const prepared = await this.prepareTurn(conversation, userId, content, override);

    let text = '';
    let usage: TokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    for await (const chunk of prepared.provider.chatStream({
      model: conversation.model,
      messages: this.context.toMessages(prepared.systemContent, prepared.kept),
      temperature: CHAT_TEMPERATURE,
    })) {
      if (chunk.delta) {
        text += chunk.delta;
        onDelta(chunk.delta);
      }
      if (chunk.usage) usage = chunk.usage;
    }

    const assistantMessage = await this.persistAssistant(conversation, userId, content, prepared, {
      content: text,
      usage,
    });
    return { userMessage: prepared.userMessage, assistantMessage };
  }

  /**
   * Shared turn preparation: resolve the provider, retrieve grounding, persist the
   * user turn, and assemble a budgeted prompt (with summary compaction). Used by
   * both the streaming and non-streaming paths.
   */
  private async prepareTurn(
    conversation: ConversationEntity,
    userId: string,
    content: string,
    override?: ModelOverride,
  ): Promise<PreparedTurn> {
    // A mid-chat provider/model switch updates the conversation for this turn
    // onward. Each assistant message still records the model that produced it, so
    // history and usage stay accurate across switches.
    this.applyOverride(conversation, override);

    const apiKey = await this.providerKeys.getDecryptedKey(conversation.providerId);
    if (!apiKey) {
      throw new BadRequestException(
        `No API key configured for ${conversation.providerId}. Add one in Settings.`,
      );
    }
    const provider = this.registry.resolveChatProvider(conversation.providerId, apiKey);
    const contextWindow =
      this.findModel(conversation.providerId, conversation.model)?.contextWindow ??
      DEFAULT_CONTEXT_WINDOW;

    // Retrieve grounding context for this query (RLS-scoped to the user).
    const retrieved = await this.retrieval.search(content, RETRIEVAL_LIMIT);

    // Persist the user turn, then assemble the prompt from full history.
    const userMessage = await this.messages.save(
      this.messages.create({ conversationId: conversation.id, userId, role: 'user', content }),
    );
    const history = await this.messages.find({
      where: { conversationId: conversation.id },
      order: { createdAt: 'ASC' },
    });
    const turns: HistoryTurn[] = history.map((m) => ({ role: m.role, content: m.content }));

    // Reuse any stored summary; only the turns after it are "recent".
    const summaryRow = await this.summaries.get(conversation.id);
    let summary = summaryRow?.summary ?? null;
    let coveredCount = Math.min(summaryRow?.coveredMessageCount ?? 0, turns.length);
    const recent = turns.slice(coveredCount);

    let systemContent = this.context.buildSystem(retrieved, summary);
    const selection = this.context.selectTurns(
      recent,
      systemContent,
      provider,
      conversation.model,
      contextWindow,
    );
    let kept = selection.kept;

    // Compaction branch: enough old turns fell out of the window, so fold them
    // into the running summary (via a cheap model) and reuse it next turn.
    if (selection.dropped.length >= COMPACT_MIN_TURNS) {
      summary = await this.summarize(conversation.providerId, summary, selection.dropped);
      coveredCount += selection.dropped.length;
      await this.summaries.upsert(
        conversation.id,
        userId,
        summary,
        coveredCount,
        estimateTokens(summary),
      );
      systemContent = this.context.buildSystem(retrieved, summary);
      kept = this.context.selectTurns(
        kept,
        systemContent,
        provider,
        conversation.model,
        contextWindow,
      ).kept;
    }

    return {
      provider,
      systemContent,
      kept,
      retrievedChunkIds: retrieved.map((chunk) => chunk.id),
      userMessage,
      isFirstExchange: history.length === 1,
    };
  }

  /** Validate and apply a mid-chat provider/model switch onto the conversation. */
  private applyOverride(conversation: ConversationEntity, override?: ModelOverride): void {
    if (!override) return;
    const providerId = override.providerId ?? conversation.providerId;
    const model = override.model ?? conversation.model;
    if (providerId === conversation.providerId && model === conversation.model) return;

    if (!this.registry.isKnownProvider(providerId)) {
      throw new BadRequestException(`Unknown provider "${providerId}"`);
    }
    if (!this.findModel(providerId, model)) {
      throw new BadRequestException(`Unknown model "${model}" for ${providerId}`);
    }
    conversation.providerId = providerId;
    conversation.model = model;
  }

  private async persistAssistant(
    conversation: ConversationEntity,
    userId: string,
    content: string,
    prepared: PreparedTurn,
    result: { content: string; usage: TokenUsage },
  ): Promise<MessageEntity> {
    // Keep only the sources the reply actually cited, renumbered to stay aligned.
    const cited = filterToCitedSources(result.content, prepared.retrievedChunkIds);
    const assistantMessage = await this.messages.save(
      this.messages.create({
        conversationId: conversation.id,
        userId,
        role: 'assistant',
        content: cited.content,
        retrievedChunkIds: cited.chunkIds,
        promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        model: conversation.model,
      }),
    );

    // First exchange names the thread; every send bumps updatedAt.
    if (prepared.isFirstExchange) conversation.title = deriveTitle(content);
    await this.conversations.save(conversation);

    return assistantMessage;
  }

  private findModel(providerId: string, model: string) {
    return this.registry
      .listAllProviders()
      .find((provider) => provider.id === providerId)
      ?.models.find((m) => m.id === model);
  }

  /** Fold dropped turns into the running summary using the provider's cheap model. */
  private async summarize(
    providerId: string,
    existingSummary: string | null,
    turns: HistoryTurn[],
  ): Promise<string> {
    const fallback = existingSummary ?? '';
    const apiKey = await this.providerKeys.getDecryptedKey(providerId);
    if (!apiKey) return fallback;

    const model =
      SUMMARY_MODELS[providerId] ??
      this.registry.listAllProviders().find((p) => p.id === providerId)?.models.at(-1)?.id;
    if (!model) return fallback;

    const transcript = turns.map((turn) => `${turn.role.toUpperCase()}: ${turn.content}`).join('\n');
    const provider = this.registry.resolveChatProvider(providerId, apiKey);
    const result = await provider.chat({
      model,
      messages: [
        {
          role: 'system',
          content:
            'You maintain a concise running summary of a conversation. Preserve facts, decisions, names, numbers, and open questions. Output only the updated summary, with no preamble.',
        },
        {
          role: 'user',
          content: `Existing summary:\n${existingSummary?.trim() || '(none yet)'}\n\nNew turns to fold in:\n${transcript}\n\nReturn the updated summary.`,
        },
      ],
      temperature: 0.2,
      maxTokens: SUMMARY_MAX_TOKENS,
    });

    return result.content.trim() || fallback;
  }
}

function deriveTitle(content: string): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  return normalized.length > 60 ? `${normalized.slice(0, 57)}...` : normalized || 'New conversation';
}
