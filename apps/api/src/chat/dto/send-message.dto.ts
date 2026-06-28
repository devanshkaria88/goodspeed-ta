import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MessageDto } from './message.dto';

export class SendMessageDto {
  @ApiProperty({ description: 'The user message to send' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20_000)
  content!: string;
}

export class SendMessageResponseDto {
  @ApiProperty({ type: MessageDto })
  userMessage!: MessageDto;

  @ApiProperty({ type: MessageDto })
  assistantMessage!: MessageDto;
}
