import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MessageDto } from './message.dto';

export class SendMessageDto {
  @ApiProperty({ description: 'The user message to send' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20_000)
  content!: string;

  @ApiPropertyOptional({
    description: 'Switch the conversation to this provider id for this turn onward',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  providerId?: string;

  @ApiPropertyOptional({ description: 'Switch the conversation to this model for this turn onward' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  model?: string;
}

export class SendMessageResponseDto {
  @ApiProperty({ type: MessageDto })
  userMessage!: MessageDto;

  @ApiProperty({ type: MessageDto })
  assistantMessage!: MessageDto;
}
