import { ApiProperty } from '@nestjs/swagger';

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

  @ApiProperty({ description: 'Whether the current user has a stored key for this provider' })
  configured!: boolean;

  @ApiProperty({ type: [ModelDto] })
  models!: ModelDto[];
}
