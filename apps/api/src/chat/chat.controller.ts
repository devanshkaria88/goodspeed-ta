import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChatService } from './chat.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import {
  ConversationDetailDto,
  ConversationDto,
  toConversationDetailDto,
  toConversationDto,
} from './dto/conversation.dto';
import { toMessageDto } from './dto/message.dto';
import { SendMessageDto, SendMessageResponseDto } from './dto/send-message.dto';

@ApiTags('chat')
@ApiBearerAuth('supabase')
@Controller('conversations')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Post()
  @ApiCreatedResponse({ type: ConversationDto })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateConversationDto,
  ): Promise<ConversationDto> {
    return toConversationDto(await this.chat.createConversation(user.id, dto));
  }

  @Get()
  @ApiOkResponse({ type: [ConversationDto] })
  async list(): Promise<ConversationDto[]> {
    return (await this.chat.listConversations()).map(toConversationDto);
  }

  @Get(':id')
  @ApiOkResponse({ type: ConversationDetailDto })
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<ConversationDetailDto> {
    const conversation = await this.chat.getConversation(id);
    const messages = await this.chat.getMessages(id);
    return toConversationDetailDto(conversation, messages);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.chat.deleteConversation(id);
  }

  @Post(':id/messages')
  @ApiCreatedResponse({ type: SendMessageResponseDto })
  async sendMessage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ): Promise<SendMessageResponseDto> {
    const { userMessage, assistantMessage } = await this.chat.sendMessage(user.id, id, dto.content, {
      providerId: dto.providerId,
      model: dto.model,
    });
    return {
      userMessage: toMessageDto(userMessage),
      assistantMessage: toMessageDto(assistantMessage),
    };
  }

  @Post(':id/messages/stream')
  @ApiOperation({
    summary: 'Send a message and stream the assistant reply as Server-Sent Events',
  })
  @ApiProduces('text/event-stream')
  async streamMessage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
    @Res() res: Response,
  ): Promise<void> {
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // Disable proxy buffering so tokens flush immediately.
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();

    try {
      const { userMessage, assistantMessage } = await this.chat.streamMessage(
        user.id,
        id,
        dto.content,
        (delta) => writeEvent(res, 'delta', { delta }),
        { providerId: dto.providerId, model: dto.model },
      );
      writeEvent(res, 'done', {
        userMessage: toMessageDto(userMessage),
        assistantMessage: toMessageDto(assistantMessage),
      });
    } catch (error) {
      writeEvent(res, 'error', {
        message: error instanceof Error ? error.message : 'Streaming failed',
      });
    } finally {
      res.end();
    }
  }
}

function writeEvent(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}
