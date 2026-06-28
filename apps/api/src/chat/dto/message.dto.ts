import { ApiProperty } from '@nestjs/swagger';
import type { MessageEntity } from '../message.entity';

export class TokenUsageDto {
  @ApiProperty()
  promptTokens!: number;

  @ApiProperty()
  completionTokens!: number;

  @ApiProperty()
  totalTokens!: number;
}

export class MessageDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  conversationId!: string;

  @ApiProperty({ enum: ['user', 'assistant'] })
  role!: 'user' | 'assistant';

  @ApiProperty()
  content!: string;

  @ApiProperty({ type: [String], description: 'Chunk ids that grounded this answer' })
  retrievedChunkIds!: string[];

  @ApiProperty({ type: TokenUsageDto })
  usage!: TokenUsageDto;

  @ApiProperty({ nullable: true })
  model!: string | null;

  @ApiProperty()
  createdAt!: string;
}

export function toMessageDto(entity: MessageEntity): MessageDto {
  return {
    id: entity.id,
    conversationId: entity.conversationId,
    role: entity.role,
    content: entity.content,
    retrievedChunkIds: entity.retrievedChunkIds ?? [],
    usage: {
      promptTokens: entity.promptTokens,
      completionTokens: entity.completionTokens,
      totalTokens: entity.totalTokens,
    },
    model: entity.model,
    createdAt: entity.createdAt.toISOString(),
  };
}
