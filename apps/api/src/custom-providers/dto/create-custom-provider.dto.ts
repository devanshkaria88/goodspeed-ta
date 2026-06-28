import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsSafeProviderUrl } from '../validators/is-safe-provider-url.validator';

// Strip control characters (defense in depth against header/log injection) and
// trim, so a malformed value fails as a clean 400 rather than a 500 deeper down.
// eslint-disable-next-line no-control-regex -- intentionally targets control chars
const CONTROL_CHARS = new RegExp('[\\u0000-\\u001f\\u007f]', 'g');
const sanitize = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.replace(CONTROL_CHARS, '').trim() : value;

export class CustomModelDto {
  @ApiProperty({ description: 'Model id sent to the endpoint, e.g. llama3.2' })
  @Transform(sanitize)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  id!: string;

  @ApiPropertyOptional({ description: 'Display label; defaults to the model id' })
  @IsOptional()
  @Transform(sanitize)
  @IsString()
  @MaxLength(80)
  label?: string;

  @ApiPropertyOptional({ description: 'Token context window; defaults to 128000' })
  @IsOptional()
  @IsInt()
  @Min(256)
  @Max(2_000_000)
  contextWindow?: number;
}

export class CreateCustomProviderDto {
  @ApiProperty({ description: 'Display name for the provider' })
  @Transform(sanitize)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  label!: string;

  @ApiProperty({ description: 'OpenAI-compatible base URL, e.g. http://localhost:11434/v1' })
  @Transform(sanitize)
  @IsString()
  @MaxLength(2048)
  @IsSafeProviderUrl()
  baseUrl!: string;

  @ApiProperty({ type: [CustomModelDto], description: 'Models this endpoint serves' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CustomModelDto)
  models!: CustomModelDto[];

  @ApiPropertyOptional({
    description:
      'API key for the endpoint. Optional for keyless local servers. Stored encrypted, never returned.',
  })
  @IsOptional()
  @Transform(sanitize)
  @IsString()
  @MaxLength(500)
  apiKey?: string;
}
