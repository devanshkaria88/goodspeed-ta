import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class CreateProviderKeyDto {
  // Validated against the registry (config-driven), not a fixed enum, so a new
  // OpenAI-compatible provider in the catalog is accepted with no DTO change.
  @ApiProperty({ description: 'Chat provider id this key belongs to (one of GET /providers)' })
  @IsString()
  @IsNotEmpty()
  providerId!: string;

  @ApiProperty({ description: 'The provider API key. Stored encrypted, never returned.' })
  @IsString()
  @IsNotEmpty()
  apiKey!: string;
}
