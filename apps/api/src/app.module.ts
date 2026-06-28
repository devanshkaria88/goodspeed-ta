import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AiModule } from './ai/ai.module';
import { AuthModule } from './auth/auth.module';
import { ChatModule } from './chat/chat.module';
import { CryptoModule } from './crypto/crypto.module';
import { DatabaseModule } from './database/database.module';
import { CustomProvidersModule } from './custom-providers/custom-providers.module';
import { DocumentsModule } from './documents/documents.module';
import { HealthModule } from './health/health.module';
import { ProviderKeysModule } from './provider-keys/provider-keys.module';
import { ProvidersModule } from './providers/providers.module';
import { UsageModule } from './usage/usage.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Host-dev reads the repo-root .env; in Docker, env is injected by compose.
      envFilePath: ['../../.env'],
    }),
    DatabaseModule,
    CryptoModule,
    AiModule,
    AuthModule,
    HealthModule,
    DocumentsModule,
    ProviderKeysModule,
    CustomProvidersModule,
    ProvidersModule,
    ChatModule,
    UsageModule,
  ],
})
export class AppModule {}
