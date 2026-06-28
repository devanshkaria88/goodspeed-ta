import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ModelDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty({ description: 'Token budget for the model' })
  contextWindow!: number;
}

export class ProviderDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty({ description: 'Whether the provider is usable (a stored key, or a custom provider)' })
  configured!: boolean;

  @ApiProperty({ description: 'True for a user-defined custom provider' })
  isCustom!: boolean;

  @ApiPropertyOptional({ description: 'Base URL, set only for custom providers' })
  baseUrl?: string;

  @ApiProperty({ type: [ModelDto] })
  models!: ModelDto[];
}
