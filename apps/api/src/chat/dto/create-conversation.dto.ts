import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { PROVIDER_IDS, type ProviderId } from '@goodspeed/types';

export class CreateConversationDto {
  @ApiPropertyOptional({ description: 'Optional title; derived from the first message if omitted' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiProperty({ enum: PROVIDER_IDS })
  @IsIn(PROVIDER_IDS)
  providerId!: ProviderId;

  @ApiProperty({ description: 'Model id from the provider listModels()' })
  @IsString()
  @IsNotEmpty()
  model!: string;
}
