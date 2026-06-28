import { Module } from '@nestjs/common';
import { CustomProvidersModule } from '../custom-providers/custom-providers.module';
import { ProvidersController } from './providers.controller';

@Module({
  imports: [CustomProvidersModule],
  controllers: [ProvidersController],
})
export class ProvidersModule {}
