import { ApiProperty } from '@nestjs/swagger';
import type { ConversationEntity } from '../conversation.entity';
import type { MessageEntity } from '../message.entity';
import { MessageDto, toMessageDto } from './message.dto';

export class ConversationDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  providerId!: string;

  @ApiProperty()
  model!: string;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class ConversationDetailDto extends ConversationDto {
  @ApiProperty({ type: [MessageDto] })
  messages!: MessageDto[];
}

export function toConversationDto(entity: ConversationEntity): ConversationDto {
  return {
    id: entity.id,
    title: entity.title,
    providerId: entity.providerId,
    model: entity.model,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

export function toConversationDetailDto(
  entity: ConversationEntity,
  messages: MessageEntity[],
): ConversationDetailDto {
  return { ...toConversationDto(entity), messages: messages.map(toMessageDto) };
}
