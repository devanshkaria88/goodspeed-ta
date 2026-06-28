import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AiModule } from './ai/ai.module';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './database/database.module';
import { DocumentsModule } from './documents/documents.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Host-dev reads the repo-root .env; in Docker, env is injected by compose.
      envFilePath: ['../../.env'],
    }),
    DatabaseModule,
    AiModule,
    AuthModule,
    HealthModule,
    DocumentsModule,
  ],
})
export class AppModule {}
