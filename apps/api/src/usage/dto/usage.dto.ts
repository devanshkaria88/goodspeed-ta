import { ApiProperty } from '@nestjs/swagger';

export class UsageTotalsDto {
  @ApiProperty()
  conversations!: number;

  @ApiProperty({ description: 'Assistant replies generated' })
  messages!: number;

  @ApiProperty()
  promptTokens!: number;

  @ApiProperty()
  completionTokens!: number;

  @ApiProperty()
  totalTokens!: number;
}

export class ModelUsageDto {
  @ApiProperty()
  model!: string;

  @ApiProperty()
  messages!: number;

  @ApiProperty()
  promptTokens!: number;

  @ApiProperty()
  completionTokens!: number;

  @ApiProperty()
  totalTokens!: number;
}

export class UsageDto {
  @ApiProperty({ type: UsageTotalsDto })
  totals!: UsageTotalsDto;

  @ApiProperty({ type: [ModelUsageDto], description: 'Token usage broken down by model' })
  byModel!: ModelUsageDto[];
}
