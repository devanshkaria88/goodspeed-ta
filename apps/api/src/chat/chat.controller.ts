import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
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
    const { userMessage, assistantMessage } = await this.chat.sendMessage(user.id, id, dto.content);
    return {
      userMessage: toMessageDto(userMessage),
      assistantMessage: toMessageDto(assistantMessage),
    };
  }
}
