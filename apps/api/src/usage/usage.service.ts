import { Injectable } from '@nestjs/common';
import { TransactionContextService } from '../database/transaction-context.service';
import { ModelUsageDto, UsageDto, UsageTotalsDto } from './dto/usage.dto';

/**
 * Aggregates token usage from the caller's assistant messages. RLS scopes every
 * query to the user, so the totals are inherently per-user.
 */
@Injectable()
export class UsageService {
  constructor(private readonly tx: TransactionContextService) {}

  async getUsage(): Promise<UsageDto> {
    const [totalsRow] = await this.tx.manager.query(`
      SELECT
        (SELECT count(*) FROM conversations)::int AS conversations,
        count(*)::int AS messages,
        coalesce(sum(prompt_tokens), 0)::int AS "promptTokens",
        coalesce(sum(completion_tokens), 0)::int AS "completionTokens",
        coalesce(sum(total_tokens), 0)::int AS "totalTokens"
      FROM messages
      WHERE role = 'assistant'
    `);

    const byModel: ModelUsageDto[] = await this.tx.manager.query(`
      SELECT
        model,
        count(*)::int AS messages,
        coalesce(sum(prompt_tokens), 0)::int AS "promptTokens",
        coalesce(sum(completion_tokens), 0)::int AS "completionTokens",
        coalesce(sum(total_tokens), 0)::int AS "totalTokens"
      FROM messages
      WHERE role = 'assistant' AND model IS NOT NULL
      GROUP BY model
      ORDER BY "totalTokens" DESC
    `);

    return { totals: totalsRow as UsageTotalsDto, byModel };
  }
}
