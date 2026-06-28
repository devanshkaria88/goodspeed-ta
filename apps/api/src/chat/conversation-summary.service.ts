import { Injectable } from '@nestjs/common';
import { TransactionContextService } from '../database/transaction-context.service';
import { ConversationSummaryEntity } from './conversation-summary.entity';

/** Persists and reuses per-conversation running summaries. RLS-scoped. */
@Injectable()
export class ConversationSummaryService {
  constructor(private readonly tx: TransactionContextService) {}

  private get repo() {
    return this.tx.manager.getRepository(ConversationSummaryEntity);
  }

  get(conversationId: string): Promise<ConversationSummaryEntity | null> {
    return this.repo.findOne({ where: { conversationId } });
  }

  async upsert(
    conversationId: string,
    userId: string,
    summary: string,
    coveredMessageCount: number,
    tokenCount: number,
  ): Promise<ConversationSummaryEntity> {
    const existing = await this.repo.findOne({ where: { conversationId } });
    if (existing) {
      existing.summary = summary;
      existing.coveredMessageCount = coveredMessageCount;
      existing.tokenCount = tokenCount;
      return this.repo.save(existing);
    }
    return this.repo.save(
      this.repo.create({ conversationId, userId, summary, coveredMessageCount, tokenCount }),
    );
  }
}
