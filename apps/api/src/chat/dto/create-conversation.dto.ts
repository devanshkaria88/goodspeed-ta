import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateConversationDto {
  @ApiPropertyOptional({ description: 'Optional title; derived from the first message if omitted' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  // Validated against the registry, not a fixed enum, so config-driven providers work.
  @ApiProperty({ description: 'Chat provider id (one of GET /providers)' })
  @IsString()
  @IsNotEmpty()
  providerId!: string;

  @ApiProperty({ description: 'Model id from the provider listModels()' })
  @IsString()
  @IsNotEmpty()
  model!: string;
}
