import { Module } from '@nestjs/common';
import { ProviderKeysModule } from '../provider-keys/provider-keys.module';
import { ProvidersController } from './providers.controller';

@Module({
  imports: [ProviderKeysModule],
  controllers: [ProvidersController],
})
export class ProvidersModule {}
