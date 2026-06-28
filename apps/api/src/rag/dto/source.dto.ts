import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';

/** Resolves chunk ids (stored as a message's citations) to readable sources. */
export class ResolveChunksDto {
  @ApiProperty({ type: [String], description: 'Chunk ids to resolve' })
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  ids!: string[];
}

export class SourceDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  documentId!: string;

  @ApiProperty()
  documentTitle!: string;

  @ApiProperty({ description: 'A short excerpt of the cited chunk' })
  snippet!: string;
}
