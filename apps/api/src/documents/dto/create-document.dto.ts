import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateDocumentDto {
  @ApiProperty({ example: 'Onboarding guide', maxLength: 500 })
  @IsString()
  @MaxLength(500)
  title!: string;

  @ApiProperty({ example: 'The full text of the document...' })
  @IsString()
  content!: string;

  @ApiPropertyOptional({ type: [String], example: ['hr', 'onboarding'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}
