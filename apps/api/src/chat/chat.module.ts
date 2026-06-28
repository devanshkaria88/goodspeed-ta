import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RagModule } from '../rag/rag.module';
import { ProviderKeysModule } from '../provider-keys/provider-keys.module';
import { ConversationEntity } from './conversation.entity';
import { ConversationSummaryEntity } from './conversation-summary.entity';
import { MessageEntity } from './message.entity';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ContextManagerService } from './context-manager.service';
import { ConversationSummaryService } from './conversation-summary.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ConversationEntity, MessageEntity, ConversationSummaryEntity]),
    RagModule,
    ProviderKeysModule,
  ],
  controllers: [ChatController],
  providers: [ChatService, ContextManagerService, ConversationSummaryService],
  exports: [ChatService, ContextManagerService],
})
export class ChatModule {}
