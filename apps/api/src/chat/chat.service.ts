import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ProviderRegistry } from '@goodspeed/ai';
import { TransactionContextService } from '../database/transaction-context.service';
import { PROVIDER_REGISTRY } from '../ai/ai.module';
import { RetrievalService } from '../rag/retrieval.service';
import { ProviderKeysService } from '../provider-keys/provider-keys.service';
import { ConversationEntity } from './conversation.entity';
import { MessageEntity } from './message.entity';
import { ContextManagerService } from './context-manager.service';
import type { CreateConversationDto } from './dto/create-conversation.dto';

const RETRIEVAL_LIMIT = 6;
const DEFAULT_CONTEXT_WINDOW = 128_000;
const CHAT_TEMPERATURE = 0.3;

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
  ): Promise<{ userMessage: MessageEntity; assistantMessage: MessageEntity }> {
    const conversation = await this.getConversation(conversationId);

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
      this.messages.create({ conversationId, userId, role: 'user', content }),
    );
    const history = await this.messages.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
    });

    const { messages } = this.context.build({
      provider,
      model: conversation.model,
      contextWindow,
      retrieved,
      history: history.map((m) => ({ role: m.role, content: m.content })),
    });

    const result = await provider.chat({
      model: conversation.model,
      messages,
      temperature: CHAT_TEMPERATURE,
    });

    const assistantMessage = await this.messages.save(
      this.messages.create({
        conversationId,
        userId,
        role: 'assistant',
        content: result.content,
        retrievedChunkIds: retrieved.map((chunk) => chunk.id),
        promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        model: conversation.model,
      }),
    );

    // First exchange names the thread; every send bumps updatedAt.
    if (history.length === 1) conversation.title = deriveTitle(content);
    await this.conversations.save(conversation);

    return { userMessage, assistantMessage };
  }

  private findModel(providerId: string, model: string) {
    return this.registry
      .listAllProviders()
      .find((provider) => provider.id === providerId)
      ?.models.find((m) => m.id === model);
  }
}

function deriveTitle(content: string): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  return normalized.length > 60 ? `${normalized.slice(0, 57)}...` : normalized || 'New conversation';
}
