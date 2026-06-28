import { ApiProperty } from '@nestjs/swagger';
import type { DocumentEntity } from '../document.entity';

export class DocumentDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  content!: string;

  @ApiProperty({ type: [String] })
  tags!: string[];

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

/** Entity -> response DTO. Drops user_id (implicit via auth) and any internals. */
export function toDocumentDto(entity: DocumentEntity): DocumentDto {
  return {
    id: entity.id,
    title: entity.title,
    content: entity.content,
    tags: entity.tags,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
